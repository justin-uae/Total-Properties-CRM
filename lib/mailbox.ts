import crypto from 'crypto';
import path from 'path';
import nodemailer from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer';
import MailComposer from 'nodemailer/lib/mail-composer';
import { ImapFlow, type MessageStructureObject } from 'imapflow';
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
 *  - Sending: the CRM's general SMTP_* relay (SendGrid), or the mailbox's own SMTP server when
 *    MAILBOX_SMTP_HOST is set (it isn't: that server's IP got onto the Spamhaus blocklist). A copy is appended to the IMAP Sent folder so it also shows in
 *    Outlook / on the phone (turn off with MAILBOX_SAVE_SENT_TO_IMAP=false for servers such as
 *    Gmail or Microsoft 365 that already file SMTP-sent mail themselves).
 *
 * Attachments of synced mail are NOT copied into Supabase storage (the mailbox holds GBs a
 * month): only their metadata is stored, and getImapAttachment() streams one from the mail server
 * when someone opens it. Attachments of mail written in the CRM are FileObjects (uploaded by the
 * composer), and forwarding a synced message copies just that message's attachments.
 *
 * Credentials are read from env vars only — never stored in the database.
 */

/** FileObject.module for email attachments; VIEW on it is what gates /api/files/[id] downloads. */
export const EMAIL_MODULE = 'email-center';

export type EmailAddress = { name?: string; address: string };
/**
 * fileId: stored in FileObject (composed / forwarded mail).
 * index: position among a synced message's attachments (its URL key), fetched from the mail server on
 * demand — by MIME `part` when known (large messages: only that part is downloaded), else by re-parsing.
 */
export type EmailAttachmentMeta = { fileId?: string; index?: number; part?: string; filename: string; size: number; contentType: string; inline?: boolean };

const FIRST_SYNC_LOOKBACK_DAYS = 30;
// Sized for a 512 MB Render instance with a mailbox whose messages run up to ~30 MB: messages are
// downloaded in chunks of at most FETCH_CHUNK messages / FETCH_CHUNK_BYTES (a single bigger message
// goes alone), at most MAX_MESSAGES_PER_FOLDER_PER_RUN per folder per run — the next run (every
// 5 min from cron, every 2 min while the Email Center is open) carries on from there.
const MAX_MESSAGES_PER_FOLDER_PER_RUN = 40;
const FETCH_CHUNK = 10;
const FETCH_CHUNK_BYTES = 8 * 1024 * 1024;
// Messages up to this size are downloaded whole and parsed. Bigger ones (this mailbox has many
// 10–30 MB emails) are never downloaded whole: only their MIME structure and text parts are
// fetched, and each attachment is downloaded on its own when opened — parsing a 30 MB email in
// one go costs ~180 MB of memory, too much for a 512 MB instance.
const FULL_PARSE_MAX_BYTES = 3 * 1024 * 1024;
const TEXT_PART_MAX_BYTES = 2 * 1024 * 1024;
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
    socketTimeout: 5 * 60_000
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
  if (await prisma.emailMessage.findUnique({ where: { folder_imapUid: { folder, imapUid } }, select: { id: true } })) return false;

  // The row id is chosen up front so inline images (cid:) can point at its attachment URL.
  const id = crypto.randomUUID();
  let html = typeof parsed.html === 'string' ? parsed.html : null;
  const attachments: EmailAttachmentMeta[] = (parsed.attachments || []).map((a, index) => {
    const filename = a.filename || (a.contentType?.startsWith('image/') ? `image-${index + 1}.${a.contentType.split('/')[1] || 'img'}` : `attachment-${index + 1}`);
    let inline = false;
    if (html && a.cid) {
      const ref = `cid:${a.cid}`;
      if (html.includes(ref)) {
        html = html.split(ref).join(`/api/email/messages/${id}/attachments/${index}`);
        inline = true;
      }
    }
    return { index, filename, size: a.size || 0, contentType: a.contentType || 'application/octet-stream', inline };
  });
  const text = parsed.text || (html ? htmlToText(html) : '');
  const from = addressList(parsed.from)[0];
  const references = Array.isArray(parsed.references) ? parsed.references.join(' ') : parsed.references || null;

  await prisma.emailMessage.create({
    data: {
      id,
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
      ...(() => {
        const body = capBody(html, text);
        return { bodyHtml: body.html, bodyText: body.text, snippet: body.text.replace(/\s+/g, ' ').slice(0, 200) };
      })(),
      attachments,
      isRead: folder === 'sent' ? true : seen,
      occurredAt: parsed.date || new Date()
    }
  }).catch((err) => {
    // A concurrent sync (another instance / overlapping cron) may have stored it first.
    if (err?.code === 'P2002') return;
    throw err;
  });
  return true;
}

// Bodies live in Postgres: cap them so a few huge newsletters can't eat the database quota (which
// would take the whole CRM down). An oversized HTML body falls back to its plain text.
const MAX_STORED_HTML = 400 * 1024;
const MAX_STORED_TEXT = 100 * 1024;
function capBody(html: string | null, text: string) {
  const note = '\n\n[Message shortened in the CRM — open it in Outlook or webmail to see all of it.]';
  const cappedText = text.length > MAX_STORED_TEXT ? text.slice(0, MAX_STORED_TEXT) + note : text;
  if (html && html.length > MAX_STORED_HTML) return { html: null, text: cappedText || htmlToText(html).slice(0, MAX_STORED_TEXT) + note };
  return { html, text: cappedText };
}

function structureLeaves(node: MessageStructureObject | undefined, out: MessageStructureObject[] = []) {
  if (!node) return out;
  if (node.childNodes?.length) node.childNodes.forEach((child) => structureLeaves(child, out));
  else out.push(node);
  return out;
}

async function readPart(client: ImapFlow, uid: number | string, part: string, maxBytes?: number) {
  const { content } = await client.download(String(uid), part, { uid: true, ...(maxBytes ? { maxBytes } : {}) });
  const chunks: Buffer[] = [];
  for await (const chunk of content) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/**
 * Large message: builds the record from envelope + MIME structure, downloading only the text
 * parts. Must not run inside a fetch loop (it issues its own IMAP commands).
 */
async function storeFromStructure(
  client: ImapFlow,
  folder: 'inbox' | 'sent',
  imapUid: string,
  m: { uid: number; seen: boolean; envelope: any; structure?: MessageStructureObject }
) {
  const messageId = m.envelope?.messageId || null;
  if (messageId && (await prisma.emailMessage.findFirst({ where: { folder, messageId }, select: { id: true } }))) return false;
  if (await prisma.emailMessage.findUnique({ where: { folder_imapUid: { folder, imapUid } }, select: { id: true } })) return false;

  const id = crypto.randomUUID();
  const leaves = structureLeaves(m.structure);
  const filenameOf = (n: MessageStructureObject) => n.dispositionParameters?.filename || n.parameters?.name || '';
  const isAttachment = (n: MessageStructureObject) => n.disposition === 'attachment' || Boolean(filenameOf(n)) || !n.type?.startsWith('text/');
  const htmlNode = leaves.find((n) => n.type === 'text/html' && !isAttachment(n));
  const textNode = leaves.find((n) => n.type === 'text/plain' && !isAttachment(n));

  let html = htmlNode ? (await readPart(client, m.uid, htmlNode.part || '1', TEXT_PART_MAX_BYTES)).toString('utf8') : null;
  let text = textNode ? (await readPart(client, m.uid, textNode.part || '1', TEXT_PART_MAX_BYTES)).toString('utf8') : '';
  const attachments: EmailAttachmentMeta[] = leaves.filter(isAttachment).map((n, index) => {
    const contentType = n.type || 'application/octet-stream';
    const cid = n.id ? n.id.replace(/^<|>$/g, '') : '';
    let inline = false;
    if (html && cid && html.includes(`cid:${cid}`)) {
      html = html.split(`cid:${cid}`).join(`/api/email/messages/${id}/attachments/${index}`);
      inline = true;
    }
    const encoded = n.size || 0;
    return {
      index,
      part: n.part || '1',
      filename: filenameOf(n) || (contentType.startsWith('image/') ? `image-${index + 1}.${contentType.split('/')[1] || 'img'}` : `attachment-${index + 1}`),
      size: n.encoding?.toLowerCase() === 'base64' ? Math.floor((encoded * 3) / 4) : encoded,
      contentType,
      inline
    };
  });
  if (!text && html) text = htmlToText(html);
  const from = m.envelope?.from?.[0];
  const list = (v: any[] | undefined) => (v || []).filter((a) => a?.address).map((a) => ({ name: a.name || undefined, address: String(a.address).toLowerCase() }));

  await prisma.emailMessage.create({
    data: {
      id,
      folder,
      direction: folder === 'inbox' ? 'inbound' : 'outbound',
      imapUid,
      messageId,
      inReplyTo: m.envelope?.inReplyTo || null,
      references: m.envelope?.inReplyTo || null,
      fromName: from?.name || null,
      fromAddress: from?.address ? String(from.address).toLowerCase() : mailboxConfig().address,
      toAddresses: list(m.envelope?.to),
      ccAddresses: list(m.envelope?.cc),
      bccAddresses: list(m.envelope?.bcc),
      subject: m.envelope?.subject || null,
      ...(() => {
        const body = capBody(html, text);
        return { bodyHtml: body.html, bodyText: body.text, snippet: body.text.replace(/\s+/g, ' ').slice(0, 200) };
      })(),
      attachments,
      isRead: folder === 'sent' ? true : m.seen,
      occurredAt: m.envelope?.date ? new Date(m.envelope.date) : new Date()
    }
  }).catch((err) => {
    if (err?.code === 'P2002') return; // a concurrent sync stored it first
    throw err;
  });
  return true;
}

/** Headers-only record — for a message that couldn't be imported — so nothing silently disappears. */
async function storeHeadersOnly(folder: 'inbox' | 'sent', imapUid: string, seen: boolean, envelope: any, note: string) {
  const from = envelope?.from?.[0];
  const list = (v: any[] | undefined) => (v || []).filter((a) => a?.address).map((a) => ({ name: a.name || undefined, address: String(a.address).toLowerCase() }));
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
      const meta: { uid: number; size: number; seen: boolean; envelope: any; structure?: MessageStructureObject }[] = [];
      for await (const m of client.fetch(batch, { uid: true, flags: true, size: true, envelope: true, bodyStructure: true }, { uid: true })) {
        meta.push({ uid: m.uid, size: m.size || 0, seen: Boolean(m.flags?.has('\\Seen')), envelope: m.envelope, structure: m.bodyStructure });
      }
      meta.sort((a, b) => a.uid - b.uid);
      const chunks: (typeof meta)[] = [];
      for (const m of meta) {
        const last = chunks[chunks.length - 1];
        const lastBytes = last ? last.reduce((sum, c) => sum + c.size, 0) : 0;
        if (last && last.length < FETCH_CHUNK && lastBytes + m.size <= FETCH_CHUNK_BYTES) last.push(m);
        else chunks.push([m]);
      }
      for (const chunk of chunks) {
        for (const m of chunk.filter((c) => c.size > FULL_PARSE_MAX_BYTES)) {
          try {
            if (await storeFromStructure(client, folder, `${uidValidity}:${m.uid}`, m)) imported++;
          } catch (err) {
            // Keep its headers so it's still visible. If even that fails (database unavailable),
            // the throw aborts the sync before lastUid moves past this chunk (retried next run).
            console.error(`[mailbox] could not import large ${folder} uid ${m.uid}:`, err);
            await storeHeadersOnly(folder, `${uidValidity}:${m.uid}`, m.seen, m.envelope, 'This email could not be displayed in the CRM. Open it in Outlook or webmail to read it.');
            imported++;
          }
        }
        const small = chunk.filter((c) => c.size <= FULL_PARSE_MAX_BYTES);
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
              // Unparseable message: keep its headers so it's still visible. If even that fails
              // (database unavailable), the throw aborts the sync before lastUid moves past this chunk.
              console.error(`[mailbox] could not import ${folder} uid ${uid}:`, err);
              await storeHeadersOnly(folder, `${uidValidity}:${uid}`, m.seen, m.envelope, 'This email could not be displayed in the CRM. Open it in Outlook or webmail to read it.');
              imported++;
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

// ─── On-demand attachments ───────────────────────────────────────────────────

type ImapAttachment = { filename: string; contentType: string; content: Buffer };
type MessageRef = { id: string; folder: string; imapUid: string | null; attachments: unknown };

// Opening an email with several inline images requests each one separately: cache the parsed
// attachments briefly (bounded by size) and share in-flight downloads, so the message is pulled
// from the mail server once rather than once per image.
const ATTACHMENT_CACHE_TTL_MS = 10 * 60_000;
const ATTACHMENT_CACHE_MAX_BYTES = 30 * 1024 * 1024;
const attachmentCache = new Map<string, { at: number; bytes: number; items: ImapAttachment[] }>();
const attachmentFetches = new Map<string, Promise<ImapAttachment[]>>();

function cacheAttachments(id: string, items: ImapAttachment[]) {
  const bytes = items.reduce((sum, a) => sum + a.content.length, 0);
  if (bytes > ATTACHMENT_CACHE_MAX_BYTES / 2) return;
  const now = Date.now();
  for (const [key, entry] of attachmentCache) if (now - entry.at > ATTACHMENT_CACHE_TTL_MS) attachmentCache.delete(key);
  let total = bytes + Array.from(attachmentCache.values()).reduce((sum, e) => sum + e.bytes, 0);
  for (const [key, entry] of attachmentCache) {
    if (total <= ATTACHMENT_CACHE_MAX_BYTES) break;
    attachmentCache.delete(key); // Map keeps insertion order: oldest first
    total -= entry.bytes;
  }
  attachmentCache.set(id, { at: now, bytes, items });
}

async function downloadImapAttachments(message: MessageRef): Promise<ImapAttachment[]> {
  if (!message.imapUid) throw new Error('This email has no copy on the mail server.');
  const [uidValidity, uid] = message.imapUid.split(':');
  const client = imapClient();
  try {
    await client.connect();
    const mailboxPath = message.folder === 'inbox' ? 'INBOX' : await findSentPath(client);
    if (!mailboxPath) throw new Error('The Sent folder could not be found on the mail server.');
    // readOnly (EXAMINE): opening an attachment must not change anything on the server.
    const lock = await client.getMailboxLock(mailboxPath, { readOnly: true });
    try {
      const gone = new Error('This email is no longer on the mail server (it may have been deleted or moved in Outlook).');
      if (!client.mailbox || String(client.mailbox.uidValidity) !== uidValidity) throw gone;
      const msg = await client.fetchOne(uid, { source: true }, { uid: true });
      if (!msg || !msg.source) throw gone;
      const parsed = await simpleParser(msg.source);
      return (parsed.attachments || []).map((a, index) => ({
        filename: a.filename || `attachment-${index + 1}`,
        contentType: a.contentType || 'application/octet-stream',
        content: a.content
      }));
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}

async function imapAttachmentsFor(message: MessageRef) {
  const cached = attachmentCache.get(message.id);
  if (cached && Date.now() - cached.at < ATTACHMENT_CACHE_TTL_MS) return cached.items;
  let pending = attachmentFetches.get(message.id);
  if (!pending) {
    pending = downloadImapAttachments(message)
      .then((items) => { cacheAttachments(message.id, items); return items; })
      .finally(() => attachmentFetches.delete(message.id));
    attachmentFetches.set(message.id, pending);
  }
  return pending;
}

/** Downloads just one MIME part (large messages) — memory is the attachment's size, not the email's. */
async function downloadImapPart(message: MessageRef, meta: EmailAttachmentMeta): Promise<ImapAttachment> {
  if (!message.imapUid || !meta.part) throw new Error('Attachment not found.');
  const [uidValidity, uid] = message.imapUid.split(':');
  const client = imapClient();
  try {
    await client.connect();
    const mailboxPath = message.folder === 'inbox' ? 'INBOX' : await findSentPath(client);
    if (!mailboxPath) throw new Error('The Sent folder could not be found on the mail server.');
    const lock = await client.getMailboxLock(mailboxPath, { readOnly: true });
    try {
      if (!client.mailbox || String(client.mailbox.uidValidity) !== uidValidity) {
        throw new Error('This email is no longer on the mail server (it may have been deleted or moved in Outlook).');
      }
      return { filename: meta.filename, contentType: meta.contentType, content: await readPart(client, uid, meta.part) };
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}

/** One attachment of a synced message, pulled from the mail server. */
export async function getImapAttachment(message: MessageRef, index: number) {
  const meta = ((message.attachments as EmailAttachmentMeta[]) || []).find((a) => a.index === index);
  if (meta?.part) return downloadImapPart(message, meta);
  const items = await imapAttachmentsFor(message);
  const item = items[index];
  if (!item) throw new Error('Attachment not found.');
  return item;
}

/**
 * For forwarding: makes every attachment of the message a stored FileObject (so the composer can
 * send it), copying from the mail server only the ones that aren't stored yet.
 */
export async function materializeAttachments(message: MessageRef): Promise<EmailAttachmentMeta[]> {
  const meta = ((message.attachments as EmailAttachmentMeta[]) || []).filter((a) => !a.inline);
  if (meta.every((a) => a.fileId)) return meta;
  const needsParse = meta.some((a) => !a.fileId && !a.part);
  const items = needsParse ? await imapAttachmentsFor(message) : [];
  const out: EmailAttachmentMeta[] = [];
  for (const a of meta) {
    if (a.fileId) { out.push(a); continue; }
    const item = a.part ? await downloadImapPart(message, a) : typeof a.index === 'number' ? items[a.index] : undefined;
    if (!item) continue;
    const file = await storeAttachment(item.content, item.filename, item.contentType);
    out.push({ fileId: file.id, filename: file.originalName, size: file.size, contentType: file.mimeType });
  }
  return out;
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

// ─── Images inside the message (signature, pasted pictures) ──────────────────

const INLINE_IMAGE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
const MAX_INLINE_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Moves pasted images (data: URIs) into file storage and points the HTML at /api/files/<id>.
 * Left in the HTML they bloat every stored copy, and Gmail / Outlook don't display them.
 * Named by content hash, so saving the same draft again reuses the stored file. Other image types
 * (an SVG in a quoted email, say) are left alone rather than blocking the send.
 */
export async function storePastedImages(html: string): Promise<string> {
  const sources = new Set(Array.from(html.matchAll(/src="(data:[^"]*)"/gi), (m) => m[1]));
  let out = html;
  for (const source of sources) {
    const match = source.match(/^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=\s]+)$/i);
    const type = match?.[1].toLowerCase() || '';
    if (!match || !INLINE_IMAGE_TYPES[type]) continue;
    const content = Buffer.from(match[2], 'base64');
    if (content.length > MAX_INLINE_IMAGE_BYTES) continue;
    const storedName = `email/inline-${crypto.createHash('sha256').update(content).digest('hex')}.${INLINE_IMAGE_TYPES[type]}`;
    let file = await prisma.fileObject.findFirst({ where: { storedName }, select: { id: true } });
    if (!file) {
      await uploadFile(storedName, content, type);
      file = await prisma.fileObject.create({
        data: { module: EMAIL_MODULE, originalName: `image.${INLINE_IMAGE_TYPES[type]}`, storedName, mimeType: type, size: content.length, isPrivate: true },
        select: { id: true }
      });
    }
    out = out.split(source).join(`/api/files/${file.id}`);
  }
  return out;
}

/**
 * Outside recipients can't open /api/files/... (it needs a CRM login), so each image travels with
 * the email as an inline attachment (cid:), which mail clients display without fetching anything.
 */
export async function embedCrmImages(html: string): Promise<{ html: string; attachments: Mail.Attachment[] }> {
  const pattern = /src="(?:https?:\/\/[^"/]+)?\/api\/files\/([\w-]+)"/gi;
  const ids = Array.from(new Set(Array.from(html.matchAll(pattern), (m) => m[1])));
  if (!ids.length) return { html, attachments: [] };
  const files = await prisma.fileObject.findMany({ where: { id: { in: ids }, module: EMAIL_MODULE, mimeType: { in: Object.keys(INLINE_IMAGE_TYPES) } } });
  const known = new Set<string>();
  const attachments: Mail.Attachment[] = [];
  for (const f of files) {
    try {
      const content = Buffer.from(await (await downloadFile(f.storedName)).arrayBuffer());
      attachments.push({ filename: f.originalName, contentType: f.mimeType, content, cid: `${f.id}@crm.inline`, contentDisposition: 'inline' });
      known.add(f.id);
    } catch (err) {
      // A missing signature picture must not stop the email itself.
      console.error('[mailbox] inline image unavailable:', f.id, err);
    }
  }
  return { html: html.replace(pattern, (tag, id) => (known.has(id) ? `src="cid:${id}@crm.inline"` : tag)), attachments };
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
  // The CRM's own copy keeps the /api/files links; only the outgoing email carries the images.
  const embedded = await embedCrmImages(input.html);
  const messageId = `<${crypto.randomUUID()}@${cfg.address.split('@')[1] || 'crm.local'}>`;
  const text = htmlToText(input.html);
  const mail: Mail.Options = {
    from: { name: cfg.name, address: cfg.address },
    to: input.to,
    cc: input.cc?.length ? input.cc : undefined,
    bcc: input.bcc?.length ? input.bcc : undefined,
    subject: input.subject,
    html: embedded.html,
    text,
    attachments: [...attachments, ...embedded.attachments],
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
