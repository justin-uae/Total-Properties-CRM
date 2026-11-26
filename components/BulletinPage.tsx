'use client';

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Eye, Megaphone, Send, TestTube2, X, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BUSINESS_CENTRES } from '@/lib/modules';
import { Spinner } from '@/components/ui/Spinner';
import { RichTextEditor } from '@/components/ui/RichTextEditor';
import { AttachmentPicker, type AttachmentRef } from '@/components/ui/AttachmentPicker';
import { fmtDate } from '@/lib/utils';

const ALL_LOCATIONS = 'All Locations';

type Tenant = { id: string; companyName: string; contactName: string; email: string; businessCentre: string; validEmail: boolean };
type RecipientResult = { clientId: string; companyName: string; email: string; ok: boolean; error?: string };
type Bulletin = {
  id: string; subject: string; category: string; bodyHtml: string; location: string; audience: string; recipients: RecipientResult[];
  attachments: AttachmentRef[]; sentCount: number; failedCount: number; sentByName: string | null; createdAt: string;
};

export function BulletinPage() {
  const [loading, setLoading] = useState(true);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [history, setHistory] = useState<Bulletin[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [sender, setSender] = useState('');
  const [canSend, setCanSend] = useState(true);

  const [location, setLocation] = useState(ALL_LOCATIONS);
  const [audience, setAudience] = useState<'all' | 'selected'>('all');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [tenantSearch, setTenantSearch] = useState('');
  const [category, setCategory] = useState('Announcement');
  const [subject, setSubject] = useState('');
  const [html, setHtml] = useState('');
  const [editorKey, setEditorKey] = useState(1);
  const [attachments, setAttachments] = useState<AttachmentRef[]>([]);
  const [sendCopy, setSendCopy] = useState(true);

  const [sending, setSending] = useState(false);
  const [testing, setTesting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  async function load() {
    const res = await fetch('/api/bulletins');
    const json = await res.json().catch(() => ({}));
    setTenants(json.tenants || []);
    setHistory(json.history || []);
    setCategories(json.categories || []);
    setSender(json.sender || '');
    setCanSend(json.canSend !== false);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const atLocation = useMemo(() => tenants.filter((t) => location === ALL_LOCATIONS || t.businessCentre === location), [tenants, location]);
  const reachable = useMemo(() => atLocation.filter((t) => t.validEmail), [atLocation]);
  const recipients = audience === 'all' ? reachable : reachable.filter((t) => picked.has(t.id));
  const noEmail = atLocation.filter((t) => !t.validEmail);
  const noLocation = tenants.filter((t) => !t.businessCentre);
  const countFor = (loc: string) => tenants.filter((t) => t.validEmail && (loc === ALL_LOCATIONS || t.businessCentre === loc)).length;

  const listed = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    return atLocation.filter((t) => !q || `${t.companyName} ${t.contactName} ${t.email}`.toLowerCase().includes(q));
  }, [atLocation, tenantSearch]);

  function toggle(id: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const messageEmpty = !html.replace(/<[^>]+>|&nbsp;|\s/g, '');
  const payload = () => ({ subject, category, html, location, audience, clientIds: Array.from(picked), attachmentIds: attachments.map((a) => a.fileId), sendCopy });

  function validate() {
    if (!subject.trim()) return 'Add a subject.';
    if (messageEmpty) return 'Write the message.';
    if (!recipients.length) return audience === 'selected' ? 'Select at least one tenant.' : 'No active tenants with an email address at this location.';
    return '';
  }

  async function sendTest() {
    setError('');
    setNotice('');
    if (!subject.trim() || messageEmpty) return setError('Add a subject and message first.');
    setTesting(true);
    const res = await fetch('/api/bulletins/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload()) });
    const json = await res.json().catch(() => ({}));
    setTesting(false);
    if (!res.ok) return setError(json.message || 'Could not send the test email');
    setNotice(`Test email sent to ${json.to}.`);
  }

  async function send() {
    setSending(true);
    setError('');
    const res = await fetch('/api/bulletins', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload()) });
    const json = await res.json().catch(() => ({}));
    setSending(false);
    setConfirming(false);
    if (!res.ok) return setError(json.message || 'Could not send the bulletin');
    const b: Bulletin = json.bulletin;
    setNotice(`Bulletin sent to ${b.sentCount} tenant${b.sentCount === 1 ? '' : 's'}${b.failedCount ? ` — ${b.failedCount} failed (see history below)` : ''}.`);
    setSubject('');
    setHtml('');
    setEditorKey((k) => k + 1);
    setAttachments([]);
    setPicked(new Set());
    setAudience('all');
    setExpanded(b.id);
    load();
  }

  if (loading) return <div className="flex justify-center p-16"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-[rgb(var(--accent))]">Communication</p>
        <h1 className="mt-1 text-2xl font-black sm:text-3xl">Tenant Bulletin</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-500">
          Send announcements, maintenance notices and business centre updates to active tenants. Each tenant receives their own email — no one sees the other recipients.
          {sender && <> Sent from <span className="font-semibold text-slate-700">{sender}</span>; replies arrive in the Email Center.</>}
        </p>
      </div>

      {!canSend && (
        <div className="card flex gap-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle className="h-5 w-5 shrink-0" /> Outgoing email (SMTP) isn&apos;t configured on the server, so bulletins can&apos;t be sent yet.</div>
      )}
      {notice && <div className="card flex items-center gap-3 border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-800"><CheckCircle2 className="h-5 w-5 shrink-0" /> {notice}</div>}
      {error && <div className="card flex items-center gap-3 border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700"><XCircle className="h-5 w-5 shrink-0" /> {error}</div>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="card space-y-6 p-5 sm:p-6">
          {/* 1. Location */}
          <section>
            <p className="label">1 · Business Centre Location</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {[ALL_LOCATIONS, ...BUSINESS_CENTRES].map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => { setLocation(loc); setPicked(new Set()); }}
                  className={`rounded-xl border px-4 py-3 text-left transition ${location === loc ? 'border-[rgb(var(--accent))] bg-[rgb(var(--accent)/0.08)] ring-1 ring-[rgb(var(--accent))]' : 'border-slate-200 hover:bg-slate-50'}`}
                >
                  <p className="text-sm font-bold">{loc}</p>
                  <p className="text-xs text-slate-500">{countFor(loc)} active tenant{countFor(loc) === 1 ? '' : 's'}</p>
                </button>
              ))}
            </div>
            {location !== ALL_LOCATIONS && noLocation.length > 0 && (
              <p className="mt-2 text-xs text-amber-700">
                {noLocation.length} active tenant{noLocation.length === 1 ? ' has' : 's have'} no Business Centre Location set and won&apos;t receive location-specific bulletins.{' '}
                <Link href="/modules/clients" className="font-semibold underline">Update in Clients / Tenants</Link>
              </p>
            )}
          </section>

          {/* 2. Recipients */}
          <section>
            <p className="label">2 · Recipients</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className={`flex flex-1 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm ${audience === 'all' ? 'border-[rgb(var(--accent))]' : 'border-slate-200'}`}>
                <input type="radio" checked={audience === 'all'} onChange={() => setAudience('all')} />
                <span><span className="font-semibold">All active tenants</span> <span className="text-slate-500">({reachable.length})</span></span>
              </label>
              <label className={`flex flex-1 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm ${audience === 'selected' ? 'border-[rgb(var(--accent))]' : 'border-slate-200'}`}>
                <input type="radio" checked={audience === 'selected'} onChange={() => setAudience('selected')} />
                <span><span className="font-semibold">Select specific tenants</span>{audience === 'selected' && <span className="text-slate-500"> ({picked.size} selected)</span>}</span>
              </label>
            </div>

            {audience === 'selected' && (
              <div className="mt-3 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-2">
                  <input value={tenantSearch} onChange={(e) => setTenantSearch(e.target.value)} placeholder="Search tenants..." className="input flex-1" />
                  <button type="button" className="btn-secondary" onClick={() => setPicked(new Set(Array.from(picked).concat(listed.filter((t) => t.validEmail).map((t) => t.id))))}>Select all</button>
                  <button type="button" className="btn-secondary" onClick={() => setPicked(new Set())}>Clear</button>
                </div>
                <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                  {listed.length === 0 && <li className="p-4 text-center text-sm text-slate-500">No active tenants{location !== ALL_LOCATIONS ? ` at ${location}` : ''}.</li>}
                  {listed.map((t) => (
                    <li key={t.id}>
                      <label className={`flex items-center gap-3 px-3 py-2 text-sm ${t.validEmail ? 'cursor-pointer hover:bg-slate-50' : 'opacity-50'}`}>
                        <input type="checkbox" disabled={!t.validEmail} checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{t.companyName}</span>
                          <span className="block truncate text-xs text-slate-500">{t.validEmail ? t.email : 'No valid email on file'}{location === ALL_LOCATIONS && t.businessCentre ? ` · ${t.businessCentre}` : ''}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {noEmail.length > 0 && (
              <p className="mt-2 text-xs text-amber-700">{noEmail.length} active tenant{noEmail.length === 1 ? '' : 's'} here {noEmail.length === 1 ? 'has' : 'have'} no valid email address and will be skipped.</p>
            )}
          </section>

          {/* 3. Message */}
          <section className="space-y-3">
            <p className="label">3 · Message</p>
            <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} disabled={sending}>
                {categories.map((c) => <option key={c}>{c}</option>)}
              </select>
              <input className="input" placeholder="Subject, e.g. Scheduled AC maintenance — Saturday 22 Nov" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={sending} />
            </div>
            <RichTextEditor initialHtml="" resetKey={editorKey} onChange={setHtml} disabled={sending} minHeight={260} placeholder="Dear {{contactName}}, ..." />
            <p className="text-xs text-slate-500">Personalise with <code className="rounded bg-slate-100 px-1">{'{{companyName}}'}</code> and <code className="rounded bg-slate-100 px-1">{'{{contactName}}'}</code>. The company sign-off and contact footer are added automatically.</p>
            <AttachmentPicker module="tenant-bulletin" value={attachments} onChange={setAttachments} disabled={sending} />
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={sendCopy} onChange={(e) => setSendCopy(e.target.checked)} /> Send a copy to {sender || 'me'}
            </label>
          </section>

          <div className="flex flex-col gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setPreviewing(true)} disabled={!subject && messageEmpty} className="btn-secondary flex items-center justify-center gap-2"><Eye className="h-4 w-4" /> Preview</button>
            <button type="button" onClick={sendTest} disabled={testing || sending || !canSend} className="btn-secondary flex items-center justify-center gap-2">
              {testing ? <Spinner size="sm" /> : <TestTube2 className="h-4 w-4" />} Send test to me
            </button>
            <button
              type="button"
              disabled={sending || !canSend}
              onClick={() => { const v = validate(); setError(v); setNotice(''); if (!v) setConfirming(true); }}
              className="btn-primary flex items-center justify-center gap-2"
            >
              <Send className="h-4 w-4" /> Send to {recipients.length} tenant{recipients.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>

        {/* History */}
        <div className="card h-fit overflow-hidden">
          <div className="border-b border-slate-100 p-5">
            <h2 className="font-bold">Bulletin History</h2>
            <p className="text-sm text-slate-500">The last {history.length || 0} bulletins sent.</p>
          </div>
          {history.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-400"><Megaphone className="h-8 w-8" /> No bulletins sent yet.</div>
          ) : (
            <ul className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto">
              {history.map((b) => (
                <li key={b.id} className="p-4">
                  <button type="button" onClick={() => setExpanded(expanded === b.id ? null : b.id)} className="flex w-full items-start gap-2 text-left">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[rgb(var(--accent))]">{b.category} · {b.location}</p>
                      <p className="truncate text-sm font-semibold">{b.subject}</p>
                      <p className="text-xs text-slate-500">
                        {fmtDate(b.createdAt)}{b.sentByName ? ` · ${b.sentByName}` : ''} · <span className="text-green-700">{b.sentCount} sent</span>
                        {b.failedCount > 0 && <span className="text-red-600"> · {b.failedCount} failed</span>}
                      </p>
                    </div>
                    {expanded === b.id ? <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />}
                  </button>
                  {expanded === b.id && (
                    <div className="mt-3 space-y-3">
                      <div className="prose-email max-h-60 overflow-y-auto rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm" dangerouslySetInnerHTML={{ __html: b.bodyHtml }} />
                      <ul className="max-h-60 space-y-1 overflow-y-auto text-xs">
                        {b.recipients.map((r) => (
                          <li key={r.clientId} className="flex items-start gap-2">
                            {r.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-600" /> : <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />}
                            <span className="min-w-0"><span className="font-semibold">{r.companyName}</span> <span className="text-slate-500">{r.email}</span>{r.error && <span className="block text-red-600">{r.error}</span>}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <p className="text-lg font-bold">Send this bulletin?</p>
            <p className="mt-2 text-sm text-slate-600">
              <span className="font-semibold">&ldquo;{subject}&rdquo;</span> will be emailed to <span className="font-semibold">{recipients.length} active tenant{recipients.length === 1 ? '' : 's'}</span>
              {location === ALL_LOCATIONS ? ' across all locations' : <> at <span className="font-semibold">{location}</span></>}. This can&apos;t be undone.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setConfirming(false)} disabled={sending} className="btn-secondary">Cancel</button>
              <button onClick={send} disabled={sending} className="btn-primary flex min-w-[120px] items-center justify-center gap-2">
                {sending ? <><Spinner size="sm" color="white" /> Sending...</> : 'Send now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <p className="font-bold">Preview</p>
              <button onClick={() => setPreviewing(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="overflow-y-auto p-6">
              <div className="border-t-4 border-[rgb(var(--accent))] pt-4">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[rgb(var(--accent))]">{category}{location !== ALL_LOCATIONS ? ` · ${location}` : ''}</p>
                <h2 className="mt-1 text-xl font-bold">{subject || '(no subject)'}</h2>
              </div>
              <div className="prose-email mt-3 text-sm" dangerouslySetInnerHTML={{ __html: html.replaceAll('{{companyName}}', 'Sample Tenant LLC').replaceAll('{{contactName}}', 'Sample Contact') }} />
              <p className="mt-4 text-sm text-slate-600">Kind regards,<br />Business Centre Management</p>
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-400">+ company contact footer · {attachments.length} attachment{attachments.length === 1 ? '' : 's'}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
