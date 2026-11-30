'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { BookOpen, Building2, CalendarClock, FileSignature, FileText, FolderOpen, HandCoins, ListChecks, MapPin, Pencil, Plus, ScrollText, Shapes, Trash2, Upload } from 'lucide-react';
import { DOC_CATEGORIES, DOC_FILE_ACCEPT, PM_DIRECTORY, PM_DOCUMENTS, PROPERTY_TYPES } from '@/lib/property-management';
import { Spinner } from '@/components/ui/Spinner';
import { FileChip, FileDropzone, FileRef, useFileUploads } from './files';
import { DeleteModal, FormLabel, FormModal } from './Modal';
import { PANEL, PmPerms, PmRecord, UpdatedStamp } from './shared';

const CATEGORY_META: Record<string, { icon: any; tone: string }> = {
  'Management Agreements': { icon: FileSignature, tone: 'bg-indigo-50 text-indigo-600' },
  'Property Listings': { icon: Building2, tone: 'bg-sky-50 text-sky-600' },
  'Floor Plans': { icon: Shapes, tone: 'bg-violet-50 text-violet-600' },
  Brochures: { icon: BookOpen, tone: 'bg-pink-50 text-pink-600' },
  'Required Leasing Documents': { icon: ListChecks, tone: 'bg-emerald-50 text-emerald-600' },
  'Security Deposits & Agency Fees': { icon: HandCoins, tone: 'bg-amber-50 text-amber-600' },
  'Payment Terms & Leasing Conditions': { icon: ScrollText, tone: 'bg-teal-50 text-teal-600' },
  'Other Documents': { icon: FolderOpen, tone: 'bg-slate-100 text-slate-500' }
};
const metaOf = (category: string) => CATEGORY_META[category] || CATEGORY_META['Other Documents'];
const categoryOf = (doc: PmRecord) => (CATEGORY_META[doc.data.category] ? doc.data.category : 'Other Documents');

export function ExpiryBadge({ date }: { date?: string }) {
  if (!date) return null;
  const when = new Date(`${date}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((when.getTime() - today.getTime()) / 86400000);
  if (Number.isNaN(days)) return null;
  const label = when.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const tone = days < 0 ? 'bg-rose-50 text-rose-700 ring-rose-200' : days <= 30 ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'bg-slate-50 text-slate-600 ring-slate-200';
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${tone}`}>
      <CalendarClock className="h-3 w-3" />{days < 0 ? `Expired ${label}` : days === 0 ? 'Expires today' : days <= 30 ? `Expires in ${days} day${days === 1 ? '' : 's'}` : `Valid to ${label}`}
    </span>
  );
}

/**
 * Documents grouped by category, with category filter chips. `docs` is what should be shown
 * (already filtered by the page); changes go through `setDocs`.
 */
export function DocumentLibrary({ docs, setDocs, loading, companies, companyId, areas, perms, filtered, defaultCompanyId }: {
  docs: PmRecord[];
  setDocs: React.Dispatch<React.SetStateAction<PmRecord[]>>;
  loading: boolean;
  companies: PmRecord[];
  companyId?: string;
  areas: string[];
  perms: PmPerms;
  filtered?: boolean;
  /** Company preselected for new documents when the page is filtered to one. */
  defaultCompanyId?: string;
}) {
  const [category, setCategory] = useState('');
  const [form, setForm] = useState<{ doc?: PmRecord; category?: string } | null>(null);
  const [toDelete, setToDelete] = useState<PmRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const groups = useMemo(() => DOC_CATEGORIES.map((name) => ({ name, docs: docs.filter((d) => categoryOf(d) === name) })), [docs]);
  const shown = groups.filter((g) => g.docs.length && (!category || g.name === category));
  const companyTitle = (doc: PmRecord) => companies.find((c) => c.id === doc.data.companyId)?.title || doc.data.companyName;

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    const res = await fetch(`/api/records/${toDelete.id}`, { method: 'DELETE' }).catch(() => null);
    setDeleting(false);
    if (!res?.ok) { alert('Could not delete the document'); return; }
    setDocs((prev) => prev.filter((d) => d.id !== toDelete.id));
    setToDelete(null);
  }

  const canAdd = perms.create && companies.length > 0;

  return (
    <div className="space-y-5">
      <section className={`${PANEL} p-4`}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Documents</h2>
            <p className="text-xs text-slate-500">{docs.length} document{docs.length === 1 ? '' : 's'}{filtered ? ' matching your filters' : ''}</p>
          </div>
          {canAdd && <button onClick={() => setForm({ category: category || undefined })} className="btn-primary inline-flex h-9 shrink-0 items-center gap-2 !py-0"><Upload className="h-4 w-4" />Add document</button>}
        </div>
        <div className="flex flex-wrap gap-2">
          <CategoryChip icon={FileText} label="All" count={docs.length} tone="bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]" active={!category} onClick={() => setCategory('')} />
          {groups.map((g) => (
            <CategoryChip key={g.name} icon={metaOf(g.name).icon} label={g.name} count={g.docs.length} tone={metaOf(g.name).tone} active={category === g.name} onClick={() => setCategory(category === g.name ? '' : g.name)} />
          ))}
        </div>
      </section>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner /></div>
      ) : shown.length ? (
        shown.map((g) => {
          const { icon: Icon, tone } = metaOf(g.name);
          return (
            <section key={g.name} className={`${PANEL} overflow-hidden`}>
              <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-3">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span>
                <h3 className="min-w-0 flex-1 text-sm font-bold text-slate-900">{g.name}<span className="ml-2 font-medium text-slate-400">{g.docs.length}</span></h3>
                {canAdd && (
                  <button onClick={() => setForm({ category: g.name })} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[rgb(var(--accent))] transition hover:bg-[rgb(var(--accent)/0.08)]"><Plus className="h-3.5 w-3.5" />Add</button>
                )}
              </div>
              <ul className="divide-y divide-slate-100">
                {g.docs.map((doc) => {
                  const d = doc.data;
                  const files: FileRef[] = Array.isArray(d.files) ? d.files : [];
                  return (
                    <li key={doc.id} className="group flex gap-3 px-5 py-4 transition hover:bg-slate-50/60">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <p className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{doc.title}</p>
                          <ExpiryBadge date={d.expiryDate} />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          {!companyId && <Link href={`/modules/${PM_DIRECTORY}/${d.companyId}`} className="font-semibold text-slate-600 hover:text-[rgb(var(--accent))]">{companyTitle(doc)}</Link>}
                          {d.area && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3 text-slate-400" />{d.area}</span>}
                          {d.propertyType && <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3 text-slate-400" />{d.propertyType}</span>}
                          <UpdatedStamp record={doc} />
                        </div>
                        {d.notes && <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-500 [overflow-wrap:anywhere]">{d.notes}</p>}
                        {files.length > 0 && <div className="mt-2.5 flex flex-wrap gap-1.5">{files.map((f) => <FileChip key={f.id} file={f} />)}</div>}
                      </div>
                      <div className="flex shrink-0 gap-1 sm:opacity-0 sm:transition sm:focus-within:opacity-100 sm:group-hover:opacity-100 [@media(hover:none)]:!opacity-100">
                        {perms.edit && <button onClick={() => setForm({ doc })} title="Edit" aria-label={`Edit ${doc.title}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-3.5 w-3.5" /></button>}
                        {perms.delete && <button onClick={() => setToDelete(doc)} title="Delete" aria-label={`Delete ${doc.title}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      ) : (
        <div className={`${PANEL} flex flex-col items-center px-6 py-12 text-center`}>
          <FolderOpen className="h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">{category ? `No documents in ${category}` : filtered ? 'No documents match your filters' : 'No documents yet'}</p>
          <p className="mt-0.5 max-w-sm text-xs text-slate-500">Agreements, listings, floor plans, brochures and leasing paperwork are kept here.</p>
          {canAdd && <button onClick={() => setForm({ category: category || undefined })} className="btn-secondary mt-4 inline-flex items-center gap-2"><Upload className="h-4 w-4" />Add document</button>}
        </div>
      )}

      {form && (
        <DocumentForm doc={form.doc} category={form.category} companyId={companyId} defaultCompanyId={defaultCompanyId} companies={companies} areas={areas} onClose={() => setForm(null)}
          onSaved={(record) => {
            setForm(null);
            setDocs((prev) => (prev.some((d) => d.id === record.id) ? prev.map((d) => (d.id === record.id ? record : d)) : [record, ...prev]));
          }} />
      )}
      {toDelete && (
        <DeleteModal title={`Delete “${toDelete.title}”?`} body="The document and its files will be removed. This can't be undone." busy={deleting} onConfirm={confirmDelete} onClose={() => setToDelete(null)} />
      )}
    </div>
  );
}

function CategoryChip({ icon: Icon, label, count, tone, active, onClick }: { icon: any; label: string; count: number; tone: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      className={`inline-flex items-center gap-2 rounded-xl border py-1.5 pl-1.5 pr-3 text-left text-xs font-semibold transition ${active ? 'border-[rgb(var(--accent)/0.5)] bg-[rgb(var(--accent)/0.06)] text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'} ${!count && !active ? 'opacity-60' : ''}`}>
      <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-3.5 w-3.5" /></span>
      {label}<span className="text-slate-400">{count}</span>
    </button>
  );
}

function DocumentForm({ doc, category, companyId, defaultCompanyId, companies, areas, onClose, onSaved }: {
  doc?: PmRecord; category?: string; companyId?: string; defaultCompanyId?: string; companies: PmRecord[]; areas: string[]; onClose: () => void; onSaved: (r: PmRecord) => void;
}) {
  const [form, setForm] = useState<Record<string, any>>(() => ({
    companyId: companyId || defaultCompanyId || '', category: category || '', docTitle: '', area: '', propertyType: '', expiryDate: '', notes: '', ...(doc?.data || {})
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const uploads = useFileUploads({
    module: PM_DOCUMENTS,
    initial: Array.isArray(doc?.data.files) ? doc!.data.files : [],
    onFirstName: (title) => setForm((f) => (f.docTitle ? f : { ...f, docTitle: title }))
  });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const busy = saving || uploads.uploading > 0;

  async function save() {
    if (!form.category) { setError('Choose a category.'); return; }
    if (!uploads.files.length && !String(form.notes || '').trim()) { setError('Add a file, or write the details in the notes.'); return; }
    setSaving(true);
    setError('');
    try {
      const data: Record<string, any> = { ...form, files: uploads.files, companyName: companies.find((c) => c.id === form.companyId)?.title || form.companyName || '' };
      for (const k of Object.keys(data)) if (typeof data[k] === 'string') data[k] = data[k].trim();
      const res = await fetch(doc ? `/api/records/${doc.id}` : '/api/records', {
        method: doc ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: PM_DOCUMENTS, data })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Could not save the document');
      await uploads.commit(json.record.id);
      onSaved(json.record);
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <FormModal title={doc ? 'Edit document' : 'Add document'} subtitle={companyId ? companies.find((c) => c.id === companyId)?.title : 'Excel, PDF, Word or image files'} icon={FileText}
      busy={busy} saving={saving} error={error || uploads.error} submitLabel={doc ? 'Save changes' : 'Save document'} onSubmit={save} onClose={onClose}>
      <div className="space-y-5">
        <FileDropzone uploads={uploads} accept={DOC_FILE_ACCEPT} hint="Excel, CSV, PDF, Word, JPG or PNG — up to 10 MB each" disabled={saving} />
        <div>
          <p className="mb-1.5 text-sm font-semibold text-slate-700">Category<span className="ml-0.5 text-rose-500">*</span></p>
          <div className="grid gap-2 sm:grid-cols-2">
            {DOC_CATEGORIES.map((name) => {
              const { icon: Icon, tone } = metaOf(name);
              const active = form.category === name;
              return (
                <button key={name} type="button" disabled={saving} aria-pressed={active} onClick={() => set('category', name)}
                  className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-sm transition ${active ? 'border-[rgb(var(--accent))] bg-[rgb(var(--accent)/0.06)] font-semibold text-slate-900' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span>{name}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {!companyId && (
            <FormLabel label="Management company" required className="sm:col-span-2">
              <select className="input" required disabled={saving} value={form.companyId} onChange={(e) => set('companyId', e.target.value)}>
                <option value="">Select a company...</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </FormLabel>
          )}
          <FormLabel label="Document title" required className="sm:col-span-2">
            <input className="input" required disabled={saving} value={form.docTitle} onChange={(e) => set('docTitle', e.target.value)} placeholder="e.g. Management agreement 2026" />
          </FormLabel>
          <FormLabel label="Location" hint="if it only covers one">
            <input className="input" list="pm-doc-areas" disabled={saving} value={form.area || ''} onChange={(e) => set('area', e.target.value)} placeholder="All locations" />
            <datalist id="pm-doc-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
          </FormLabel>
          <FormLabel label="Property type" hint="if it only covers one">
            <select className="input" disabled={saving} value={form.propertyType || ''} onChange={(e) => set('propertyType', e.target.value)}>
              <option value="">All property types</option>
              {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </FormLabel>
          <FormLabel label="Expiry date" hint="optional">
            <input type="date" className="input" disabled={saving} value={form.expiryDate || ''} onChange={(e) => set('expiryDate', e.target.value)} />
          </FormLabel>
          <FormLabel label="Notes" className="sm:col-span-2">
            <textarea rows={3} className="input resize-y" disabled={saving} value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} />
          </FormLabel>
        </div>
      </div>
    </FormModal>
  );
}
