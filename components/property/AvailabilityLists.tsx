'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Inbox, Trash2, Upload, X } from 'lucide-react';
import { LIST_FILE_ACCEPT, PM_DIRECTORY, PM_LISTS } from '@/lib/property-management';
import { Spinner } from '@/components/ui/Spinner';
import { FileChip, FileDropzone, FileRef, useFileUploads } from './files';
import { PANEL, PmPerms, PmRecord } from './shared';

const fmtDay = (v?: string) => (v ? new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

/**
 * Availability lists received from management companies. With `companyId` it shows / adds lists
 * for that company only; without it, the latest lists across all companies.
 */
export function AvailabilityLists({ companyId, companies, perms, limit }: { companyId?: string; companies: PmRecord[]; perms: PmPerms; limit?: number }) {
  const [lists, setLists] = useState<PmRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showUpload, setShowUpload] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/records?module=${PM_LISTS}${companyId ? `&companyId=${companyId}` : ''}`, { cache: 'no-store' });
    const json = await res.json().catch(() => ({}));
    setLists((json.records || []).sort((a: PmRecord, b: PmRecord) => String(b.data.receivedDate || b.createdAt).localeCompare(String(a.data.receivedDate || a.createdAt))));
    setLoading(false);
  }

  useEffect(() => { load(); }, [companyId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function remove(list: PmRecord) {
    if (!confirm(`Delete "${list.title}" and its files?`)) return;
    setDeleting(list.id);
    const res = await fetch(`/api/records/${list.id}`, { method: 'DELETE' });
    if (res.ok) setLists((prev) => prev.filter((l) => l.id !== list.id));
    else alert('Could not delete the list');
    setDeleting(null);
  }

  const companyName = (id: string) => companies.find((c) => c.id === id)?.title;
  const shown = limit ? lists.slice(0, limit) : lists;

  return (
    <section className={PANEL}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-bold text-slate-900">{companyId ? 'Availability lists received' : 'Latest availability lists'}</h2>
          <p className="text-xs text-slate-500">Excel, PDF or image files sent by {companyId ? 'this company' : 'management companies'}.</p>
        </div>
        {perms.create && (
          <button onClick={() => setShowUpload(true)} className="btn-secondary inline-flex shrink-0 items-center gap-2 !py-1.5"><Upload className="h-4 w-4" />Upload list</button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : shown.length ? (
        <ul className="divide-y divide-slate-100">
          {shown.map((list) => {
            const files: FileRef[] = Array.isArray(list.data.files) ? list.data.files : [];
            return (
              <li key={list.id} className="group flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{list.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {!companyId && list.data.companyId && (
                      <><Link href={`/modules/${PM_DIRECTORY}/${list.data.companyId}`} className="font-semibold text-slate-600 hover:text-[rgb(var(--accent))]">{companyName(list.data.companyId) || list.data.companyName}</Link> · </>
                    )}
                    Received {fmtDay(list.data.receivedDate) || fmtDay(list.createdAt)}
                    {list.data.updatedByName && <> · added by {list.data.updatedByName}</>}
                  </p>
                  {list.data.notes && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{list.data.notes}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {files.map((f) => <FileChip key={f.id} file={f} />)}
                  {perms.delete && (
                    <button onClick={() => remove(list)} disabled={deleting === list.id} title="Delete list" aria-label={`Delete ${list.title}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100 [@media(hover:none)]:!opacity-100">
                      {deleting === list.id ? <Spinner size="sm" /> : <Trash2 className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center px-6 py-8 text-center">
          <Inbox className="h-6 w-6 text-slate-300" />
          <p className="mt-2 text-sm text-slate-500">No availability lists uploaded yet.</p>
        </div>
      )}

      {showUpload && (
        <UploadListModal companyId={companyId} companies={companies} onClose={() => setShowUpload(false)}
          onSaved={(record) => { setShowUpload(false); setLists((prev) => [record, ...prev]); }} />
      )}
    </section>
  );
}

function UploadListModal({ companyId, companies, onClose, onSaved }: { companyId?: string; companies: PmRecord[]; onClose: () => void; onSaved: (r: PmRecord) => void }) {
  const [form, setForm] = useState({ companyId: companyId || '', listTitle: '', receivedDate: new Date().toISOString().slice(0, 10), notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const uploads = useFileUploads({ module: PM_LISTS, onFirstName: (title) => setForm((f) => (f.listTitle ? f : { ...f, listTitle: title })) });
  const { files, uploading } = uploads;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!files.length) { setError('Add at least one file.'); return; }
    setSaving(true);
    setError('');
    const data = { ...form, listTitle: form.listTitle.trim(), notes: form.notes.trim(), files, companyName: companies.find((c) => c.id === form.companyId)?.title || '' };
    const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ module: PM_LISTS, data }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.message || 'Could not save the list'); setSaving(false); return; }
    await uploads.commit(json.record.id);
    onSaved(json.record);
  }

  const busy = saving || uploading > 0;

  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="list-upload-title">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <form onSubmit={save} className="relative flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]"><Upload className="h-5 w-5" /></span>
          <h2 id="list-upload-title" className="flex-1 text-lg font-bold text-slate-900">Upload availability list</h2>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <FileDropzone uploads={uploads} accept={LIST_FILE_ACCEPT} hint="Excel, CSV, PDF, JPG or PNG — up to 10 MB each" disabled={saving} />
          {!companyId && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">Management company<span className="ml-0.5 text-rose-500">*</span></span>
              <select className="input" required disabled={busy} value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}>
                <option value="">Select a company...</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
          )}
          <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">List title<span className="ml-0.5 text-rose-500">*</span></span>
              <input className="input" required disabled={busy} value={form.listTitle} onChange={(e) => setForm({ ...form, listTitle: e.target.value })} placeholder="e.g. November availability" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">Received on</span>
              <input type="date" className="input" disabled={busy} value={form.receivedDate} onChange={(e) => setForm({ ...form, receivedDate: e.target.value })} />
            </label>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Notes</span>
            <textarea rows={2} className="input resize-y" disabled={busy} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </label>
        </div>
        {(error || uploads.error) && <p className="mx-6 mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error || uploads.error}</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary inline-flex items-center justify-center gap-2">{saving && <Spinner size="sm" color="white" />}Save list</button>
        </div>
      </form>
    </div>
  );
}

