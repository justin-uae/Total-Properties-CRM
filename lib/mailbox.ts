import crypto from 'crypto';
import path from 'path';
import nodemailer from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer';
import MailComposer from 'nodemailer/lib/mail-composer';
import { ImapFlow } from 'imapflow';
import { simpleParser, type AddressObject } from 'mailparser';
import { prisma } from '@/lib/db';
import { downloadFile, uploadFile } from '@/lib/storage';
import { getSettings, setSetting } from '@/lib/settings';
import { htmlToText } from '@/lib/sanitizeEmailHtml';

/**
 * The company mailbox behind the Email Center (e.g. karen@totalproperty.ae).
 *
 *  - Receiving: IMAP. INBOX and the server's Sent folder are mirrored into EmailMessage by
 *    syncMailbox() — on demand from the Email Center and every 5 minutes from the automation cron.
 *  - Sending: the mailbox's own SMTP server (MAILBOX_SMTP_*), or the CRM's general SMTP_* relay
 *    when that isn't set. A copy is appended to the IMAP Sent folder so it also shows in
 *    Outlook / on the phone (turn off with MAILBOX_SAVE_SENT_TO_IMAP=false for servers such as
 *    Gmail or Microsoft 365 that already file SMTP-sent mail themselves).
 *
 * Credentials are read from env vars only — never stored in the database.
 */

/** FileObject.module for email attachments; VIEW on it is what gates /api/files/[id] downloads. */
export const EMAIL_MODULE = 'email-center';

export type EmailAddress = { name?: string; address: string };
export type EmailAttachmentMeta = { fileId: string; filename: string; size: number; contentType: string; inline?: boolean };

const FIRST_SYNC_LOOKBACK_DAYS = 30;
// Kept small so a sync fits comfortably in a 512 MB Render instance: messages are downloaded
// FETCH_CHUNK at a time, at most MAX_MESSAGES_PER_FOLDER_PER_RUN per folder per run (the next run —
// every 5 min from cron, every 2 min while the Email Center is open — carries on from there).
const MAX_MESSAGES_PER_FOLDER_PER_RUN = 40;
const FETCH_CHUNK = 10;
// A message bigger than this is stored from its headers only (no body / attachments).
const MAX_MESSAGE_BYTES = 30 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
const SYNC_STATE_KEY = 'emailCenterSync';
export const SIGNATURE_KEY = 'emailCenterSignature';

const env = (name: string) => (process.env[name] || '').trim();
const flag = (name: string, fallback: boolean) => (env(name) ? env(name).toLowerCase() !== 'false' : fallback);

export function mailboxConfig() {
  const address = env('MAILBOX_ADDRESS').toLowerCase();
  const sharedPass = process.env.MAILBOX_PASSWORD || '';
  const imapHost = env('MAILBOX_IMAP_HOST');
  const smtpHost = env('MAILBOX_SMTP_HOST');
  return {
    address,
    name: env('MAILBOX_NAME') || 'Total Business Centres',
    imap: address && imapHost
      ? {
          host: imapHost,
          port: Number(env('MAILBOX_IMAP_PORT') || 993),
          secure: flag('MAILBOX_IMAP_SECURE', true),
          user: env('MAILBOX_IMAP_USER') || address,
          pass: process.env.MAILBOX_IMAP_PASS || sharedPass
        }
      : null,
    smtp: address && smtpHost
      ? {
          host: smtpHost,
          port: Number(env('MAILBOX_SMTP_PORT') || 587),
          user: env('MAILBOX_SMTP_USER') || address,
          pass: process.env.MAILBOX_SMTP_PASS || sharedPass
        }
      : null,
    saveSentToImap: flag('MAILBOX_SAVE_SENT_TO_IMAP', true)
  };
}

/** True when mail can go out as the mailbox address (own SMTP, or the general relay). */
export function mailboxCanSend() {
  const cfg = mailboxConfig();
  return Boolean(cfg.address && (cfg.smtp || env('SMTP_HOST')));
}

/** SMTP transport for the mailbox, falling back to the CRM's general SMTP_* settings. */
export function mailboxTransport(opts: { pool?: boolean } = {}) {
  const cfg = mailboxConfig();
  const pool = opts.pool ? { pool: true as const, maxConnections: 3, maxMessages: 100 } : {};
  if (cfg.smtp) {
    return nodemailer.createTransport({
      host: cfg.smtp.host,
      port: cfg.smtp.port,
      secure: cfg.smtp.port === 465,
      auth: { user: cfg.smtp.user, pass: cfg.smtp.pass },
      ...pool
    });
  }
  return relayTransport(opts);
}

/**
 * The CRM's general outgoing relay (SMTP_* — SendGrid), used for invoices, reminders and Tenant
 * Bulletins. Bulk mail goes this way rather than through the mailbox's own (cPanel) SMTP, whose
 * hourly sending cap a bulletin to every tenant could hit, delaying Karen's normal mail.
 */
export function relayTransport(opts: { pool?: boolean } = {}) {
  if (!env('SMTP_HOST')) throw new Error('SMTP is not configured');
  const port = Number(env('SMTP_PORT') || 587);
  return nodemailer.createTransport({
    host: env('SMTP_HOST'),
    port,
    secure: port === 465,
    auth: env('SMTP_USER') ? { user: env('SMTP_USER'), pass: process.env.SMTP_PASS } : undefined,
    ...(opts.pool ? { pool: true as const, maxConnections: 3, maxMessages: 100 } : {})
  });
}

function imapClient() {
  const cfg = mailboxConfig();
  if (!cfg.imap) throw new Error('The mailbox is not connected — set MAILBOX_ADDRESS, MAILBOX_IMAP_HOST and the mailbox password.');
  const client = new ImapFlow({
    host: cfg.imap.host,
    port: cfg.imap.port,
    secure: cfg.imap.secure,
    auth: { user: cfg.imap.user, pass: cfg.imap.pass },
    logger: false,
    connectionTimeout: 30_000,
    greetingTimeout: 15_000,
    socketTimeout: 120_000
  });
  // ImapFlow is an EventEmitter: a socket error / timeout with no 'error' listener is thrown as an
  // uncaught exception and kills the whole Node process (Render then answers 502). The pending
  // command still rejects, so the sync's own try/catch records the failure.
  client.on('error', (err) => console.error('[mailbox] IMAP connection error:', err?.message || err));
  return client;
}

// ─── Sync ────────────────────────────────────────────────────────────────────

type FolderState = { uidValidity: string; lastUid: number };
export type SyncState = { inbox?: FolderState; sent?: FolderState; lastSyncedAt?: string; lastError?: string | null; lastImported?: number };

export async function readSyncState(): Promise<SyncState> {
  const settings = await getSettings();
  return ((settings[SYNC_STATE_KEY] as SyncState) || {}) as SyncState;
}

function addressList(value: AddressObject | AddressObject[] | undefined): EmailAddress[] {
  const objects = Array.isArray(value) ? value : value ? [value] : [];
  return objects.flatMap((o) => o.value).filter((v) => v.address).map((v) => ({ name: v.name || undefined, address: String(v.address).toLowerCase() }));
}

async function storeAttachment(content: Buffer, filename: string, contentType: string) {
  const ext = path.extname(filename).toLowerCase().slice(0, 10);
  const storedName = `email/${crypto.randomBytes(20).toString('hex')}${ext}`;
  await uploadFile(storedName, content, contentType || 'application/octet-stream');
  return prisma.fileObject.create({
    data: { module: EMAIL_MODULE, originalName: filename, storedName, mimeType: contentType || 'application/octet-stream', size: content.length, isPrivate: true }
  });
}

async function storeFetchedMessage(folder: 'inbox' | 'sent', imapUid: string, seen: boolean, source: Buffer) {
  const parsed = await simpleParser(source);
  const messageId = parsed.messageId || null;

  // Our own CRM-sent mail is already stored (and appended to IMAP Sent) — don't import it twice.
  if (messageId && (await prisma.emailMessage.findFirst({ where: { folder, messageId }, select: { id: true } }))) return false;

  const attachments: EmailAttachmentMeta[] = [];
  const cidMap = new Map<string, string>();
  for (const a of parsed.attachments || []) {
    if (!a.content || a.size > MAX_ATTACHMENT_BYTES) continue;
    const filename = a.filename || (a.contentType?.startsWith('image/') ? `image${path.extname(a.contentType.replace('/', '.'))}` : 'attachment');
    try {
      const file = await storeAttachment(a.content, filename, a.contentType);
      const inline = Boolean(a.cid) && a.contentDisposition === 'inline';
      if (a.cid) cidMap.set(a.cid, file.id);
      attachments.push({ fileId: file.id, filename, size: a.size, contentType: a.contentType, inline });
    } catch (err) {
      console.error(`[mailbox] attachment upload failed for ${filename}:`, err);
    }
  }

  let html = typeof parsed.html === 'string' ? parsed.html : null;
  if (html && cidMap.size) {
    html = html.replace(/cid:([^"'\s)>]+)/gi, (match, cid) => (cidMap.has(cid) ? `/api/files/${cidMap.get(cid)}` : match));
  }
  const text = parsed.text || (html ? htmlToText(html) : '');
  const from = addressList(parsed.from)[0];
  const references = Array.isArray(parsed.references) ? parsed.references.join(' ') : parsed.references || null;

  await prisma.emailMessage.upsert({
    where: { folder_imapUid: { folder, imapUid } },
    update: {},
    create: {
      folder,
      direction: folder === 'inbox' ? 'inbound' : 'outbound',
      imapUid,
      messageId,
      inReplyTo: parsed.inReplyTo || null,
      references,
      fromName: from?.name || null,
      fromAddress: from?.address || mailboxConfig().address,
      toAddresses: addressList(parsed.to),
      ccAddresses: addressList(parsed.cc),
      bccAddresses: addressList(parsed.bcc),
      subject: parsed.subject || null,
      bodyHtml: html,
      bodyText: text,
      snippet: text.replace(/\s+/g, ' ').slice(0, 200),
      attachments,
      isRead: folder === 'sent' ? true : seen,
      occurredAt: parsed.date || new Date()
    }
  });
  return true;
}

/** Headers-only record for a message too large to download into the CRM. */
async function storeOversizedMessage(folder: 'inbox' | 'sent', imapUid: string, seen: boolean, envelope: any, size: number) {
  const from = envelope?.from?.[0];
  const list = (v: any[] | undefined) => (v || []).filter((a) => a?.address).map((a) => ({ name: a.name || undefined, address: String(a.address).toLowerCase() }));
  const note = `This email is ${Math.round(size / 1024 / 1024)} MB — too large to import into the CRM. Open it in Outlook or webmail to read it and download its attachments.`;
  await prisma.emailMessage.upsert({
    where: { folder_imapUid: { folder, imapUid } },
    update: {},
    create: {
      folder,
      direction: folder === 'inbox' ? 'inbound' : 'outbound',
      imapUid,
      messageId: envelope?.messageId || null,
      inReplyTo: envelope?.inReplyTo || null,
      fromName: from?.name || null,
      fromAddress: from?.address ? String(from.address).toLowerCase() : mailboxConfig().address,
      toAddresses: list(envelope?.to),
      ccAddresses: list(envelope?.cc),
      subject: envelope?.subject || null,
      bodyText: note,
      snippet: note,
      isRead: folder === 'sent' ? true : seen,
      occurredAt: envelope?.date ? new Date(envelope.date) : new Date()
    }
  });
}

async function syncFolder(client: ImapFlow, mailboxPath: string, folder: 'inbox' | 'sent', state: SyncState, checkpoint: () => Promise<void>) {
  const lock = await client.getMailboxLock(mailboxPath);
  try {
    const mailbox = client.mailbox;
    if (!mailbox) return 0;
    const uidValidity = String(mailbox.uidValidity);
    const previous = state[folder];
    let uids: number[];
    if (!previous || previous.uidValidity !== uidValidity) {
      const since = new Date(Date.now() - FIRST_SYNC_LOOKBACK_DAYS * 86400000);
      uids = (await client.search({ since }, { uid: true })) || [];
    } else {
      uids = ((await client.search({ uid: `${previous.lastUid + 1}:*` }, { uid: true })) || []).filter((u) => u > previous.lastUid);
    }
    uids.sort((a, b) => a - b);
    // Oldest first, capped per run; the rest is picked up by the next sync.
    const batch = uids.slice(0, MAX_MESSAGES_PER_FOLDER_PER_RUN);
    let lastUid = previous?.uidValidity === uidValidity ? previous.lastUid : 0;
    let imported = 0;
    if (batch.length) {
      // Sizes / flags / headers first (cheap), so oversized messages are never downloaded.
      // No other IMAP command may run inside a fetch loop (imapflow would deadlock), hence collecting first.
      const meta: { uid: number; size: number; seen: boolean; envelope: any }[] = [];
      for await (const m of client.fetch(batch, { uid: true, flags: true, size: true, envelope: true }, { uid: true })) {
        meta.push({ uid: m.uid, size: m.size || 0, seen: Boolean(m.flags?.has('\\Seen')), envelope: m.envelope });
      }
      meta.sort((a, b) => a.uid - b.uid);
      for (let i = 0; i < meta.length; i += FETCH_CHUNK) {
        const chunk = meta.slice(i, i + FETCH_CHUNK);
        for (const m of chunk.filter((c) => c.size > MAX_MESSAGE_BYTES)) {
          await storeOversizedMessage(folder, `${uidValidity}:${m.uid}`, m.seen, m.envelope, m.size).then(() => imported++).catch((err) => console.error(`[mailbox] could not store oversized ${folder} uid ${m.uid}:`, err));
        }
        const small = chunk.filter((c) => c.size <= MAX_MESSAGE_BYTES);
        if (small.length) {
          const sources: { uid: number; source: Buffer }[] = [];
          for await (const msg of client.fetch(small.map((c) => c.uid), { uid: true, source: true }, { uid: true })) {
            if (msg.source) sources.push({ uid: msg.uid, source: msg.source });
          }
          for (const { uid, source } of sources) {
            const m = chunk.find((c) => c.uid === uid)!;
            try {
              if (await storeFetchedMessage(folder, `${uidValidity}:${uid}`, m.seen, source)) imported++;
            } catch (err) {
              console.error(`[mailbox] could not import ${folder} uid ${uid}:`, err);
            }
          }
        }
        lastUid = Math.max(lastUid, ...chunk.map((c) => c.uid));
        state[folder] = { uidValidity, lastUid };
        await checkpoint(); // progress survives a crash / restart mid-sync
      }
    }
    state[folder] = { uidValidity, lastUid };
    return imported;
  } finally {
    lock.release();
  }
}

async function findSentPath(client: ImapFlow) {
  const list = await client.list();
  return (
    list.find((m) => m.specialUse === '\\Sent')?.path ||
    list.find((m) => /^(inbox[./])?(sent|sent items|sent messages|sent mail)$/i.test(m.path))?.path ||
    null
  );
}

async function runSync() {
  const state = await readSyncState();
  const client = imapClient();
  let imported = 0;
  try {
    await client.connect();
    const checkpoint = () => setSetting(SYNC_STATE_KEY, { ...state, lastImported: imported }).then(() => undefined);
    imported += await syncFolder(client, 'INBOX', 'inbox', state, checkpoint);
    const sentPath = await findSentPath(client);
    if (sentPath) imported += await syncFolder(client, sentPath, 'sent', state, checkpoint);
    await setSetting(SYNC_STATE_KEY, { ...state, lastSyncedAt: new Date().toISOString(), lastError: null, lastImported: imported });
    return { ok: true as const, imported };
  } catch (err: any) {
    const message = err?.responseText || err?.message || 'Mailbox sync failed';
    // Keep whatever progress was made (folder UIDs) so the next run resumes from there.
    await setSetting(SYNC_STATE_KEY, { ...state, lastError: message, lastImported: imported });
    return { ok: false as const, imported, error: message };
  } finally {
    await client.logout().catch(() => undefined);
  }
}

let inFlight: ReturnType<typeof runSync> | null = null;

/** Pulls new mail from IMAP. Concurrent callers (cron + a user's Sync click) share one run. */
export function syncMailbox() {
  if (!mailboxConfig().imap) return Promise.resolve({ ok: false as const, imported: 0, error: 'Mailbox IMAP is not configured' });
  if (!inFlight) inFlight = runSync().finally(() => { inFlight = null; });
  return inFlight;
}

/** Best-effort: mirror a read / unread change back to the IMAP server so Outlook stays in step. */
export async function setImapSeen(imapUids: string[], seen: boolean) {
  const cfg = mailboxConfig();
  const uids = imapUids.map((u) => Number(u.split(':')[1])).filter(Boolean);
  if (!cfg.imap || !uids.length) return;
  const client = imapClient();
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      if (seen) await client.messageFlagsAdd(uids, ['\\Seen'], { uid: true });
      else await client.messageFlagsRemove(uids, ['\\Seen'], { uid: true });
    } finally {
      lock.release();
    }
  } catch (err) {
    console.error('[mailbox] could not update \\Seen on the server:', err);
  } finally {
    await client.logout().catch(() => undefined);
  }
}

// ─── Send ────────────────────────────────────────────────────────────────────

async function appendToImapSent(mail: Mail.Options) {
  const cfg = mailboxConfig();
  if (!cfg.imap || !cfg.saveSentToImap) return;
  const client = imapClient();
  try {
    await client.connect();
    const sentPath = await findSentPath(client);
    if (!sentPath) return;
    const node = new MailComposer(mail).compile();
    node.keepBcc = true; // the Sent copy should still show who was Bcc'd
    const raw = await node.build();
    await client.append(sentPath, raw, ['\\Seen']);
  } catch (err) {
    console.error('[mailbox] could not save a copy to the IMAP Sent folder:', err);
  } finally {
    await client.logout().catch(() => undefined);
  }
}

export async function loadAttachments(fileIds: string[]) {
  if (!fileIds.length) return { meta: [] as EmailAttachmentMeta[], mail: [] as Mail.Attachment[] };
  const files = await prisma.fileObject.findMany({ where: { id: { in: fileIds } } });
  const ordered = fileIds.map((id) => files.find((f) => f.id === id)).filter(Boolean) as typeof files;
  const mail = await Promise.all(
    ordered.map(async (f) => ({ filename: f.originalName, contentType: f.mimeType, content: Buffer.from(await (await downloadFile(f.storedName)).arrayBuffer()) }))
  );
  const meta = ordered.map((f) => ({ fileId: f.id, filename: f.originalName, size: f.size, contentType: f.mimeType }));
  return { meta, mail };
}

export async function getSignature() {
  const settings = await getSettings();
  return String(settings[SIGNATURE_KEY] || '');
}

export async function sendFromMailbox(input: {
  to: EmailAddress[];
  cc?: EmailAddress[];
  bcc?: EmailAddress[];
  subject: string;
  html: string;
  attachmentIds?: string[];
  inReplyTo?: string | null;
  references?: string | null;
  sentById?: string;
  draftId?: string | null;
}) {
  const cfg = mailboxConfig();
  if (!cfg.address) throw new Error('The company mailbox is not configured (MAILBOX_ADDRESS).');
  const transport = mailboxTransport();
  const { meta, mail: attachments } = await loadAttachments(input.attachmentIds || []);
  const messageId = `<${crypto.randomUUID()}@${cfg.address.split('@')[1] || 'crm.local'}>`;
  const text = htmlToText(input.html);
  const mail: Mail.Options = {
    from: { name: cfg.name, address: cfg.address },
    to: input.to,
    cc: input.cc?.length ? input.cc : undefined,
    bcc: input.bcc?.length ? input.bcc : undefined,
    subject: input.subject,
    html: input.html,
    text,
    attachments,
    messageId,
    inReplyTo: input.inReplyTo || undefined,
    references: input.references || undefined
  };
  await transport.sendMail(mail);

  const record = {
    folder: 'sent',
    direction: 'outbound',
    messageId,
    inReplyTo: input.inReplyTo || null,
    references: input.references || null,
    fromName: cfg.name,
    fromAddress: cfg.address,
    toAddresses: input.to,
    ccAddresses: input.cc || [],
    bccAddresses: input.bcc || [],
    subject: input.subject,
    bodyHtml: input.html,
    bodyText: text,
    snippet: text.replace(/\s+/g, ' ').slice(0, 200),
    attachments: meta,
    isRead: true,
    sentById: input.sentById || null,
    occurredAt: new Date(),
    imapUid: null
  };
  // Sending a draft turns that draft row into the sent message (its attachments come along).
  const draft = input.draftId ? await prisma.emailMessage.findFirst({ where: { id: input.draftId, folder: 'drafts' } }) : null;
  const saved = draft
    ? await prisma.emailMessage.update({ where: { id: draft.id }, data: { ...record, deletedAt: null, archivedAt: null } })
    : await prisma.emailMessage.create({ data: record });

  // Fire-and-forget — the send already succeeded; a slow or failing IMAP append must not block it.
  appendToImapSent(mail).catch(() => undefined);
  return saved;
}
