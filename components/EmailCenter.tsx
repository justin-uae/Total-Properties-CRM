'use client';

import {
  AlertTriangle, Archive, ArchiveRestore, ArrowLeft, FileText, Forward, Inbox, Mail, MailOpen, Paperclip, PenSquare,
  RefreshCw, Reply, ReplyAll, RotateCcw, Search, Send, Settings2, Star, Trash2, X
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Spinner } from '@/components/ui/Spinner';
import { RichTextEditor } from '@/components/ui/RichTextEditor';
import { AttachmentPicker, formatBytes, type AttachmentRef } from '@/components/ui/AttachmentPicker';

type Address = { name?: string; address: string };
type FolderKey = 'inbox' | 'drafts' | 'sent' | 'starred' | 'archive' | 'trash';
type ListItem = {
  id: string; folder: string; direction: string; fromName: string | null; fromAddress: string; toAddresses: Address[];
  subject: string | null; snippet: string | null; hasAttachments: boolean; isRead: boolean; isStarred: boolean;
  archivedAt: string | null; deletedAt: string | null; occurredAt: string;
};
type FullMessage = ListItem & {
  messageId: string | null; references: string | null; inReplyTo: string | null; ccAddresses: Address[]; bccAddresses: Address[];
  attachments: MessageAttachment[]; safeHtml: string; rawHtml?: string | null;
};
/** fileId: stored file (composed / forwarded mail). index: on the mail server, fetched on demand (synced mail). */
type MessageAttachment = { fileId?: string; index?: number; filename: string; size: number; contentType: string; inline?: boolean };
const attachmentUrl = (messageId: string, a: MessageAttachment) => (a.fileId ? `/api/files/${a.fileId}` : `/api/email/messages/${messageId}/attachments/${a.index}`);
type Status = {
  address: string; name: string; canReceive: boolean; canSend: boolean; lastSyncedAt: string | null; lastError: string | null;
  signature: string; counts: { unread: number; drafts: number };
};
type Draft = {
  id?: string; to: string; cc: string; bcc: string; subject: string; html: string; attachments: AttachmentRef[];
  inReplyTo?: string | null; references?: string | null; showCcBcc?: boolean; key: number; dirty?: boolean;
};

const FOLDERS: { key: FolderKey; label: string; icon: any }[] = [
  { key: 'inbox', label: 'Inbox', icon: Inbox },
  { key: 'drafts', label: 'Drafts', icon: FileText },
  { key: 'sent', label: 'Sent Items', icon: Send },
  { key: 'starred', label: 'Starred', icon: Star },
  { key: 'archive', label: 'Archive', icon: Archive },
  { key: 'trash', label: 'Deleted Items', icon: Trash2 }
];

const fmtAddress = (a: Address) => (a.name ? `${a.name} <${a.address}>` : a.address);
const fmtList = (list: Address[] | undefined) => (list || []).map(fmtAddress).join(', ');
const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function listDate(value: string) {
  const d = new Date(value);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
const fullDate = (value: string) => new Date(value).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Images stored in the CRM (/api/files/...) can't be loaded by outside recipients — drop them from quotes. */
const stripCrmImages = (html: string) => html.replace(/<img[^>]+src="\/api\/(files|email)\/[^"]*"[^>]*>/gi, '[image]');
const prefixed = (subject: string | null, prefix: 'Re' | 'Fw') => {
  const s = subject || '';
  return new RegExp(`^${prefix === 'Re' ? 're' : 'fwd?'}:`, 'i').test(s) ? s : `${prefix}: ${s}`;
};

/** Stores a picture placed inside an email or the signature; it is attached inline when sent. */
async function uploadEmailImage(file: File) {
  const form = new FormData();
  form.append('file', file);
  form.append('module', 'email-center');
  const res = await fetch('/api/email/attachments', { method: 'POST', body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'The image could not be uploaded.');
  return `/api/files/${json.file.fileId}`;
}

function EmailBody({ html }: { html: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(200);
  const measure = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (doc?.body) setHeight(Math.max(120, doc.documentElement.scrollHeight + 8));
  }, []);
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>
    body{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#0f172a;word-wrap:break-word;overflow-wrap:anywhere}
    img{max-width:100%;height:auto} table{max-width:100%} a{color:#2563eb}
    blockquote{margin:0 0 0 4px;padding-left:10px;border-left:2px solid #cbd5e1;color:#475569}
  </style></head><body>${html}</body></html>`;
  // Sandbox without allow-scripts: nothing in the message can run. allow-same-origin only lets
  // this page measure the height and lets inline images (/api/files) load with the session cookie.
  return (
    <iframe
      ref={frame}
      title="Email message"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={srcDoc}
      onLoad={() => {
        measure();
        frame.current?.contentDocument?.querySelectorAll('img').forEach((img) => img.addEventListener('load', measure));
        setTimeout(measure, 600);
      }}
      className="w-full border-0"
      style={{ height }}
    />
  );
}

export function EmailCenter() {
  const [status, setStatus] = useState<Status | null>(null);
  const [folder, setFolder] = useState<FolderKey>('inbox');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<ListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [selected, setSelected] = useState<FullMessage | null>(null);
  const [loadingMessage, setLoadingMessage] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sending, setSending] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [composeError, setComposeError] = useState('');
  const [toast, setToast] = useState('');
  const [showSignature, setShowSignature] = useState(false);
  const [signatureDraft, setSignatureDraft] = useState('');
  const [savingSignature, setSavingSignature] = useState(false);
  const [signatureError, setSignatureError] = useState('');
  const [imageBusy, setImageBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    const res = await fetch('/api/email/status');
    if (res.ok) setStatus(await res.json());
  }, []);

  const loadList = useCallback(async (opts: { page?: number; append?: boolean; quiet?: boolean } = {}) => {
    const p = opts.page ?? 0;
    if (!opts.quiet) setLoadingList(true);
    const params = new URLSearchParams({ folder, page: String(p) });
    if (search) params.set('q', search);
    if (unreadOnly) params.set('unread', '1');
    const res = await fetch(`/api/email/messages?${params}`);
    const json = await res.json().catch(() => ({ messages: [], total: 0 }));
    setItems((prev) => (opts.append ? [...prev, ...(json.messages || [])] : json.messages || []));
    setTotal(json.total || 0);
    setPage(p);
    setLoadingList(false);
  }, [folder, search, unreadOnly]);

  const sync = useCallback(async (quiet = false) => {
    setSyncing(true);
    setSyncError('');
    const res = await fetch('/api/email/sync', { method: 'POST' });
    const json = await res.json().catch(() => ({}));
    setSyncing(false);
    if (!res.ok || json.ok === false) setSyncError(json.error || json.message || 'Could not reach the mail server');
    else if (!quiet && json.imported) setToast(`${json.imported} new email${json.imported === 1 ? '' : 's'}`);
    await Promise.all([loadStatus(), loadList({ quiet: true })]);
  }, [loadList, loadStatus]);

  useEffect(() => { loadStatus(); }, [loadStatus]);
  useEffect(() => { loadList(); }, [loadList]);
  // Pull new mail when the page opens, then every 2 minutes while it stays open.
  useEffect(() => {
    sync(true);
    const t = setInterval(() => sync(true), 2 * 60 * 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function open(item: ListItem) {
    if (item.folder === 'drafts' && !item.deletedAt) return openDraft(item.id);
    setLoadingMessage(true);
    const res = await fetch(`/api/email/messages/${item.id}`);
    const json = await res.json();
    setLoadingMessage(false);
    if (!res.ok) return setToast(json.message || 'Could not open email');
    setSelected(json.message);
    if (!item.isRead) {
      setItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, isRead: true } : m)));
      loadStatus();
    }
  }

  async function openDraft(id: string) {
    const res = await fetch(`/api/email/messages/${id}`);
    const json = await res.json();
    if (!res.ok) return setToast(json.message || 'Could not open draft');
    const m: FullMessage = json.message;
    setComposeError('');
    setDraft({
      id: m.id, to: fmtList(m.toAddresses), cc: fmtList(m.ccAddresses), bcc: fmtList(m.bccAddresses), subject: m.subject || '',
      html: m.rawHtml || '', attachments: (m.attachments || []).filter((a): a is AttachmentRef => Boolean(a.fileId)), inReplyTo: m.inReplyTo, references: m.references,
      showCcBcc: Boolean(m.ccAddresses?.length || m.bccAddresses?.length), key: Date.now()
    });
  }

  const signatureBlock = () => (status?.signature ? `<p><br></p><div data-signature="1">${status.signature}</div>` : '');

  function compose() {
    setComposeError('');
    setDraft({ to: '', cc: '', bcc: '', subject: '', html: `<p><br></p>${signatureBlock()}`, attachments: [], key: Date.now() });
  }

  async function respond(mode: 'reply' | 'replyAll' | 'forward') {
    if (!selected) return;
    const m = selected;
    const mine = (status?.address || '').toLowerCase();
    const outbound = m.direction === 'outbound';
    const header = `On ${fullDate(m.occurredAt)}, ${escapeHtml(fmtAddress({ name: m.fromName || undefined, address: m.fromAddress }))} wrote:`;
    const quoted = stripCrmImages(m.safeHtml);
    const references = [m.references, m.messageId].filter(Boolean).join(' ') || null;
    setComposeError('');
    if (mode === 'forward') {
      const fwdHeader = `<p>---------- Forwarded message ----------<br>From: ${escapeHtml(fmtAddress({ name: m.fromName || undefined, address: m.fromAddress }))}<br>Date: ${fullDate(m.occurredAt)}<br>Subject: ${escapeHtml(m.subject || '')}<br>To: ${escapeHtml(fmtList(m.toAddresses))}${m.ccAddresses?.length ? `<br>Cc: ${escapeHtml(fmtList(m.ccAddresses))}` : ''}</p>`;
      // Synced mail keeps its attachments on the mail server: copy them over so they can be sent.
      let attachments: AttachmentRef[] = [];
      const real = (m.attachments || []).filter((a) => !a.inline);
      if (real.length) {
        setToast('Preparing attachments…');
        const res = await fetch(`/api/email/messages/${m.id}/attachments`, { method: 'POST' });
        const json = await res.json().catch(() => ({}));
        if (res.ok) attachments = json.attachments || [];
        else setComposeError(`Attachments couldn't be added: ${json.message || 'mail server unavailable'}. Attach them manually if needed.`);
        setToast('');
      }
      setDraft({
        to: '', cc: '', bcc: '', subject: prefixed(m.subject, 'Fw'), attachments, key: Date.now(),
        html: `<p><br></p>${signatureBlock()}<br>${fwdHeader}${quoted}`
      });
      return;
    }
    const replyTo = outbound ? m.toAddresses : [{ name: m.fromName || undefined, address: m.fromAddress }];
    const others = mode === 'replyAll'
      ? [...(outbound ? [] : m.toAddresses), ...(m.ccAddresses || [])].filter((a) => a.address.toLowerCase() !== mine && !replyTo.some((r) => r.address === a.address))
      : [];
    setDraft({
      to: fmtList(replyTo), cc: fmtList(others), bcc: '', subject: prefixed(m.subject, 'Re'), attachments: [], key: Date.now(),
      inReplyTo: m.messageId, references, showCcBcc: others.length > 0,
      html: `<p><br></p>${signatureBlock()}<br><p>${header}</p><blockquote>${quoted}</blockquote>`
    });
  }

  /** Composer edits mark the draft dirty — closing a dirty composer saves it as a draft (as Outlook does). */
  const edit = (patch: Partial<Draft>) => setDraft((cur) => (cur ? { ...cur, ...patch, dirty: true } : cur));

  async function saveDraft(d: Draft, closeAfter: boolean) {
    setSavingDraft(true);
    const res = await fetch('/api/email/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d.id, to: d.to, cc: d.cc, bcc: d.bcc, subject: d.subject, html: d.html, attachmentIds: d.attachments.map((a) => a.fileId), inReplyTo: d.inReplyTo, references: d.references })
    });
    const json = await res.json().catch(() => ({}));
    setSavingDraft(false);
    if (!res.ok) return setComposeError(json.message || 'Could not save draft');
    if (closeAfter) setDraft(null);
    else setDraft((cur) => (cur ? { ...cur, id: json.id, dirty: false } : cur));
    setToast('Draft saved');
    loadStatus();
    if (folder === 'drafts') loadList({ quiet: true });
  }

  async function closeComposer() {
    if (!draft) return;
    if (draft.dirty) await saveDraft(draft, true);
    else setDraft(null);
  }

  async function discardDraft() {
    if (!draft) return;
    if (draft.id && !window.confirm('Discard this draft?')) return;
    if (draft.id) await fetch(`/api/email/messages/${draft.id}`, { method: 'DELETE' });
    setDraft(null);
    loadStatus();
    if (folder === 'drafts') loadList({ quiet: true });
  }

  async function send() {
    if (!draft) return;
    setSending(true);
    setComposeError('');
    const res = await fetch('/api/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: draft.to, cc: draft.cc, bcc: draft.bcc, subject: draft.subject, html: draft.html, attachmentIds: draft.attachments.map((a) => a.fileId),
        inReplyTo: draft.inReplyTo, references: draft.references, draftId: draft.id
      })
    });
    const json = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) return setComposeError(json.message || 'Could not send the email');
    setDraft(null);
    setToast('Email sent');
    loadStatus();
    if (['sent', 'drafts'].includes(folder)) loadList({ quiet: true });
  }

  async function patch(id: string, body: Record<string, boolean>, removeFromList = false) {
    const res = await fetch(`/api/email/messages/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) return setToast('Could not update the email');
    if (removeFromList) {
      setItems((prev) => prev.filter((m) => m.id !== id));
      setTotal((t) => Math.max(0, t - 1));
      if (selected?.id === id) setSelected(null);
    } else {
      setItems((prev) => prev.map((m) => (m.id === id ? { ...m, ...body } : m)));
      setSelected((cur) => (cur && cur.id === id ? { ...cur, ...body } : cur));
    }
    loadStatus();
  }

  async function deleteForever(id: string) {
    if (!window.confirm('Permanently delete this email from the CRM? This cannot be undone.')) return;
    const res = await fetch(`/api/email/messages/${id}`, { method: 'DELETE' });
    if (!res.ok) return setToast('Could not delete the email');
    setItems((prev) => prev.filter((m) => m.id !== id));
    if (selected?.id === id) setSelected(null);
  }

  async function saveSignature() {
    setSavingSignature(true);
    setSignatureError('');
    const res = await fetch('/api/email/status', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ signature: signatureDraft }) });
    setSavingSignature(false);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      return setSignatureError(json.message || 'Could not save the signature');
    }
    setShowSignature(false);
    setToast('Signature saved');
    loadStatus();
  }

  const notConfigured = status && !status.address;
  const counts = status?.counts;
  const visibleAttachments = (selected?.attachments || []).filter((a) => !a.inline);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-[rgb(var(--accent))]">Communication</p>
          <h1 className="mt-1 text-2xl font-black sm:text-3xl">Email Center</h1>
          <p className="mt-1 text-sm text-slate-500">
            {status?.address ? <><span className="font-semibold text-slate-700">{status.address}</span> · </> : null}
            {status?.lastSyncedAt ? `Last synced ${listDate(status.lastSyncedAt)}` : status?.canReceive ? 'Not synced yet' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => sync()} disabled={syncing || !status?.canReceive} className="btn-secondary flex items-center gap-2">
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} /> Send / Receive
          </button>
          <button onClick={() => { setSignatureDraft(status?.signature || ''); setSignatureError(''); setShowSignature(true); }} className="btn-secondary flex items-center gap-2">
            <Settings2 className="h-4 w-4" /> <span className="hidden sm:inline">Signature</span>
          </button>
          <button onClick={compose} disabled={!status?.canSend} className="btn-primary flex items-center gap-2"><PenSquare className="h-4 w-4" /> New Email</button>
        </div>
      </div>

      {notConfigured && (
        <div className="card flex gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">The company mailbox isn't connected yet.</p>
            <p className="mt-1">Set <code>MAILBOX_ADDRESS</code>, <code>MAILBOX_PASSWORD</code>, <code>MAILBOX_IMAP_HOST</code> and <code>MAILBOX_SMTP_HOST</code> on the server (see <code>.env.example</code>), then redeploy.</p>
          </div>
        </div>
      )}
      {(syncError || status?.lastError) && !notConfigured && (
        <div className="card flex gap-3 border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p><span className="font-bold">Mail server: </span>{syncError || status?.lastError}</p>
        </div>
      )}

      <div className="card grid overflow-hidden lg:h-[calc(100vh-15rem)] lg:min-h-[560px] lg:grid-cols-[200px_minmax(280px,380px)_1fr]">
        {/* Folders */}
        <nav className={`border-b border-slate-100 p-2 lg:border-b-0 lg:border-r ${selected ? 'hidden lg:block' : ''}`}>
          <div className="flex gap-1 overflow-x-auto lg:flex-col">
            {FOLDERS.map(({ key, label, icon: Icon }) => {
              const count = key === 'inbox' ? counts?.unread : key === 'drafts' ? counts?.drafts : 0;
              return (
                <button
                  key={key}
                  onClick={() => { setFolder(key); setSelected(null); }}
                  className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold transition ${folder === key ? 'bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]' : 'text-slate-600 hover:bg-slate-50'}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 whitespace-nowrap">{label}</span>
                  {count ? <span className="rounded-full bg-[rgb(var(--accent))] px-2 text-[11px] font-bold text-white">{count}</span> : null}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Message list */}
        <section className={`flex min-h-[420px] flex-col border-b border-slate-100 lg:min-h-0 lg:border-b-0 lg:border-r ${selected ? 'hidden lg:flex' : 'flex'}`}>
          <form onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); }} className="flex items-center gap-2 border-b border-slate-100 p-2">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search mail" className="w-full bg-transparent py-2 text-sm outline-none" />
              {search && <button type="button" onClick={() => { setQuery(''); setSearch(''); }} aria-label="Clear search"><X className="h-4 w-4 text-slate-400" /></button>}
            </div>
            {folder === 'inbox' && (
              <button type="button" onClick={() => setUnreadOnly((v) => !v)} className={`rounded-xl border px-3 py-2 text-xs font-semibold ${unreadOnly ? 'border-[rgb(var(--accent))] text-[rgb(var(--accent))]' : 'border-slate-200 text-slate-500'}`}>Unread</button>
            )}
          </form>
          <div className="flex-1 overflow-y-auto">
            {loadingList ? (
              <div className="flex justify-center p-10"><Spinner /></div>
            ) : items.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">{search ? 'No emails match your search.' : 'Nothing here.'}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((m) => {
                  const who = m.direction === 'outbound' ? `To: ${(m.toAddresses || []).map((a) => a.name || a.address).join(', ') || '(no recipient)'}` : m.fromName || m.fromAddress;
                  return (
                    <li key={m.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => open(m)}
                        onKeyDown={(e) => e.key === 'Enter' && open(m)}
                        className={`flex cursor-pointer gap-2 px-3 py-3 transition ${selected?.id === m.id ? 'bg-[rgb(var(--accent)/0.1)]' : 'hover:bg-slate-50'} ${!m.isRead ? 'border-l-4 border-[rgb(var(--accent))] pl-2' : ''}`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline gap-2">
                            <p className={`flex-1 truncate text-sm ${m.isRead ? 'text-slate-700' : 'font-bold text-slate-900'}`}>{m.folder === 'drafts' ? <span className="text-red-600">[Draft] </span> : null}{who}</p>
                            <span className={`shrink-0 text-[11px] ${m.isRead ? 'text-slate-400' : 'font-bold text-[rgb(var(--accent))]'}`}>{listDate(m.occurredAt)}</span>
                          </div>
                          <p className={`truncate text-sm ${m.isRead ? 'text-slate-600' : 'font-semibold text-slate-800'}`}>{m.subject || '(no subject)'}</p>
                          <p className="truncate text-xs text-slate-400">{m.snippet}</p>
                        </div>
                        <div className="flex shrink-0 flex-col items-center gap-1">
                          <button onClick={(e) => { e.stopPropagation(); patch(m.id, { isStarred: !m.isStarred }, folder === 'starred' && m.isStarred); }} aria-label={m.isStarred ? 'Unstar' : 'Star'} className="rounded p-0.5">
                            <Star className={`h-4 w-4 ${m.isStarred ? 'fill-amber-400 text-amber-400' : 'text-slate-300 hover:text-slate-500'}`} />
                          </button>
                          {m.hasAttachments && <Paperclip className="h-3.5 w-3.5 text-slate-400" />}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {!loadingList && items.length < total && (
              <div className="p-3 text-center">
                <button onClick={() => loadList({ page: page + 1, append: true })} className="btn-secondary">Load more ({total - items.length})</button>
              </div>
            )}
          </div>
        </section>

        {/* Reading pane */}
        <section className={`min-h-[420px] flex-col overflow-hidden lg:min-h-0 ${selected ? 'flex' : 'hidden lg:flex'}`}>
          {loadingMessage ? (
            <div className="flex flex-1 items-center justify-center"><Spinner size="lg" /></div>
          ) : !selected ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center text-slate-400">
              <Mail className="h-10 w-10" />
              <p className="text-sm">Select an email to read it</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 p-2">
                <button onClick={() => setSelected(null)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Back"><ArrowLeft className="h-4 w-4" /></button>
                {!selected.deletedAt && (
                  <>
                    <ToolbarButton icon={Reply} label="Reply" onClick={() => respond('reply')} disabled={!status?.canSend} />
                    <ToolbarButton icon={ReplyAll} label="Reply all" onClick={() => respond('replyAll')} disabled={!status?.canSend} />
                    <ToolbarButton icon={Forward} label="Forward" onClick={() => respond('forward')} disabled={!status?.canSend} />
                    <span className="mx-1 h-6 w-px bg-slate-200" />
                    {selected.archivedAt
                      ? <ToolbarButton icon={ArchiveRestore} label="Move to Inbox" onClick={() => patch(selected.id, { archived: false }, folder === 'archive')} />
                      : <ToolbarButton icon={Archive} label="Archive" onClick={() => patch(selected.id, { archived: true }, folder !== 'starred')} />}
                    <ToolbarButton icon={selected.isRead ? Mail : MailOpen} label={selected.isRead ? 'Mark unread' : 'Mark read'} onClick={() => patch(selected.id, { isRead: !selected.isRead })} />
                    <ToolbarButton icon={Trash2} label="Delete" onClick={() => patch(selected.id, { deleted: true }, true)} />
                  </>
                )}
                {selected.deletedAt && (
                  <>
                    <ToolbarButton icon={RotateCcw} label="Restore" onClick={() => patch(selected.id, { deleted: false }, true)} />
                    <ToolbarButton icon={Trash2} label="Delete forever" onClick={() => deleteForever(selected.id)} danger />
                  </>
                )}
              </div>
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="flex items-start gap-2">
                  <h2 className="flex-1 text-lg font-bold leading-snug sm:text-xl">{selected.subject || '(no subject)'}</h2>
                  <button onClick={() => patch(selected.id, { isStarred: !selected.isStarred })} aria-label="Star"><Star className={`h-5 w-5 ${selected.isStarred ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} /></button>
                </div>
                <div className="mt-3 flex gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[rgb(var(--accent))] text-sm font-bold text-white">
                    {(selected.fromName || selected.fromAddress).slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold text-slate-800">{selected.fromName || selected.fromAddress} {selected.fromName && <span className="font-normal text-slate-500">&lt;{selected.fromAddress}&gt;</span>}</p>
                    <p className="break-words text-xs text-slate-500">To: {fmtList(selected.toAddresses) || '—'}</p>
                    {selected.ccAddresses?.length > 0 && <p className="break-words text-xs text-slate-500">Cc: {fmtList(selected.ccAddresses)}</p>}
                    {selected.bccAddresses?.length > 0 && <p className="break-words text-xs text-slate-500">Bcc: {fmtList(selected.bccAddresses)}</p>}
                    <p className="text-xs text-slate-400">{fullDate(selected.occurredAt)}</p>
                  </div>
                </div>
                {visibleAttachments.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {visibleAttachments.map((a) => (
                      <a key={a.fileId || `i${a.index}`} href={attachmentUrl(selected.id, a)} target="_blank" rel="noreferrer" className="flex max-w-full items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs hover:bg-slate-50">
                        <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate font-semibold text-slate-700">{a.filename}</span>
                        <span className="shrink-0 text-slate-400">{formatBytes(a.size)}</span>
                      </a>
                    ))}
                  </div>
                )}
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <EmailBody key={selected.id} html={selected.safeHtml} />
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {draft && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden bg-white shadow-2xl sm:max-h-[92vh] sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <p className="font-bold">{draft.inReplyTo ? 'Reply' : draft.subject.startsWith('Fw:') ? 'Forward' : 'New Email'}</p>
              <button onClick={closeComposer} disabled={sending || savingDraft || imageBusy} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close (saves a draft)" title="Close — saves a draft">
                {savingDraft ? <Spinner size="sm" /> : <X className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <p className="text-xs text-slate-500">From: <span className="font-semibold text-slate-700">{status?.name} &lt;{status?.address}&gt;</span></p>
              <AddressField label="To" value={draft.to} onChange={(v) => edit({ to: v })} disabled={sending}
                extra={!draft.showCcBcc && <button type="button" onClick={() => setDraft({ ...draft, showCcBcc: true })} className="shrink-0 text-xs font-semibold text-[rgb(var(--accent))]">Cc / Bcc</button>} />
              {draft.showCcBcc && (
                <>
                  <AddressField label="Cc" value={draft.cc} onChange={(v) => edit({ cc: v })} disabled={sending} />
                  <AddressField label="Bcc" value={draft.bcc} onChange={(v) => edit({ bcc: v })} disabled={sending} />
                </>
              )}
              <input className="input" placeholder="Subject" value={draft.subject} onChange={(e) => edit({ subject: e.target.value })} disabled={sending} />
              <RichTextEditor initialHtml={draft.html} resetKey={draft.key} onChange={(html) => edit({ html })} disabled={sending} uploadImage={uploadEmailImage} onBusyChange={setImageBusy} />
              <AttachmentPicker module="email-center" value={draft.attachments} onChange={(attachments) => edit({ attachments })} disabled={sending} />
              {composeError && <p className="text-sm font-semibold text-red-600">{composeError}</p>}
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <button onClick={discardDraft} disabled={sending || imageBusy} className="btn-secondary flex items-center justify-center gap-2 text-red-600"><Trash2 className="h-4 w-4" /> Discard</button>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button onClick={() => saveDraft(draft, false)} disabled={sending || savingDraft || imageBusy} className="btn-secondary">Save draft</button>
                <button onClick={send} disabled={sending || imageBusy} className="btn-primary flex min-w-[110px] items-center justify-center gap-2">
                  {sending ? <><Spinner size="sm" color="white" /> Sending...</> : <><Send className="h-4 w-4" /> Send</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showSignature && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold">Email Signature</p>
              <button onClick={() => setShowSignature(false)} disabled={imageBusy} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <p className="mb-3 text-sm text-slate-500">Added automatically to new emails, replies and forwards. Use the image button, or paste, to add a picture.</p>
            <RichTextEditor initialHtml={signatureDraft} resetKey="signature" onChange={setSignatureDraft} minHeight={140} placeholder="e.g. Karen · Business Centre Management · +971 ..." uploadImage={uploadEmailImage} onBusyChange={setImageBusy} />
            {signatureError && <p className="mt-2 text-sm font-semibold text-red-600">{signatureError}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setShowSignature(false)} disabled={imageBusy} className="btn-secondary">Cancel</button>
              <button onClick={saveSignature} disabled={savingSignature || imageBusy} className="btn-primary">{savingSignature ? 'Saving...' : 'Save signature'}</button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-lg">{toast}</div>}
    </div>
  );
}

function ToolbarButton({ icon: Icon, label, onClick, disabled, danger }: { icon: any; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} title={label} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-600 hover:bg-slate-100'}`}>
      <Icon className="h-4 w-4" /> <span className="hidden xl:inline">{label}</span>
    </button>
  );
}

function AddressField({ label, value, onChange, disabled, extra }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; extra?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3">
      <span className="w-8 shrink-0 text-xs font-semibold text-slate-500">{label}</span>
      <input className="w-full bg-transparent py-2 text-sm outline-none" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder="name@example.com, ..." />
      {extra}
    </div>
  );
}
