'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Banknote, Building2, Calculator, CalendarClock, FileSignature, Handshake, MapPin, Pencil, Percent, Plus, Trash2, Wallet } from 'lucide-react';
import { COMMISSION_PAYERS, COMMISSION_RATE_TYPES, COMMISSION_VAT, DOC_FILE_ACCEPT, PM_COMMISSIONS, PM_DIRECTORY, PROPERTY_TYPES } from '@/lib/property-management';
import { Spinner } from '@/components/ui/Spinner';
import { ExpiryBadge } from './Documents';
import { FileChip, FileDropzone, FileRef, useFileUploads } from './files';
import { DeleteModal, FormLabel, FormModal, FormSection } from './Modal';
import { CompanyAvatar, PANEL, PmPerms, PmRecord, UpdatedStamp } from './shared';

const [PERCENT, FIXED] = COMMISSION_RATE_TYPES;
const PAYMENT_DUE = ['On signing of the tenancy contract', 'When the first cheque clears', 'Within 30 days of invoice', 'End of the month of signing'];

const KIND_META: Record<string, { icon: any; tone: string; section: string; empty: string }> = {
  Commission: { icon: Percent, tone: 'bg-emerald-50 text-emerald-700', section: 'Commission rates', empty: 'No commission rates yet.' },
  'Referral Fee': { icon: Handshake, tone: 'bg-violet-50 text-violet-700', section: 'Referral fees', empty: 'No referral fees yet.' }
};
const kindOf = (r: PmRecord) => (KIND_META[r.data.kind] ? r.data.kind : 'Commission');

/** Accepts stored numbers and typed text such as "150,000"; NaN when empty or not a number. */
function toNumber(value: unknown) {
  const s = String(value ?? '').replace(/[,\s]/g, '');
  return s === '' ? NaN : Number(s);
}
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** The rate and what it is measured in: { big: "5%", unit: "of annual rent" }. */
function rateParts(d: Record<string, any>) {
  const rate = toNumber(d.rate);
  if (!Number.isFinite(rate)) return { big: '—', unit: '' };
  if (d.rateType === PERCENT) return { big: `${num(rate)}%`, unit: 'of annual rent' };
  if (d.rateType === FIXED) return { big: `AED ${num(rate)}`, unit: 'fixed' };
  return { big: `${num(rate)} month${rate === 1 ? '' : 's'}`, unit: 'of rent' };
}

export function rateLabel(d: Record<string, any>) {
  const { big, unit } = rateParts(d);
  return `${big} ${unit}`.trim();
}

/** What the entry comes to for a yearly rent, with the minimum applied. VAT is not added. */
function estimate(d: Record<string, any>, rent: number) {
  const rate = toNumber(d.rate);
  if (!Number.isFinite(rate)) return NaN;
  const amount = d.rateType === PERCENT ? (rent * rate) / 100 : d.rateType === FIXED ? rate : (rent / 12) * rate;
  const minimum = toNumber(d.minimum);
  return Math.max(amount, Number.isFinite(minimum) ? minimum : 0);
}

const fmtDay = (v?: string) => (v ? new Date(`${v}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

/**
 * Commission rates and referral fees: by company on the main page, by kind inside a company
 * profile. `records` is what should be shown (already filtered); changes go through `setRecords`.
 */
export function CommissionLibrary({ records, setRecords, loading, companies, companyId, areas, perms, filtered, defaultCompanyId }: {
  records: PmRecord[];
  setRecords: React.Dispatch<React.SetStateAction<PmRecord[]>>;
  loading: boolean;
  companies: PmRecord[];
  companyId?: string;
  areas: string[];
  perms: PmPerms;
  filtered?: boolean;
  defaultCompanyId?: string;
}) {
  const [form, setForm] = useState<{ record?: PmRecord; kind?: string; companyId?: string } | null>(null);
  const [toDelete, setToDelete] = useState<PmRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [rentText, setRentText] = useState('');
  const rent = toNumber(rentText);
  const showEstimate = Number.isFinite(rent) && rent > 0;

  const groups = useMemo(() => {
    const sorted = [...records].sort((a, b) => Number(a.status === 'Inactive') - Number(b.status === 'Inactive') || kindOf(a).localeCompare(kindOf(b)) || a.title.localeCompare(b.title));
    if (companyId) return Object.keys(KIND_META).map((kind) => ({ key: kind, kind, company: undefined as PmRecord | undefined, records: sorted.filter((r) => kindOf(r) === kind) }));
    return companies.map((company) => ({ key: company.id, kind: undefined as string | undefined, company: company as PmRecord | undefined, records: sorted.filter((r) => r.data.companyId === company.id) })).filter((g) => g.records.length);
  }, [records, companies, companyId]);

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    const res = await fetch(`/api/records/${toDelete.id}`, { method: 'DELETE' }).catch(() => null);
    setDeleting(false);
    if (!res?.ok) { alert('Could not delete this entry'); return; }
    setRecords((prev) => prev.filter((r) => r.id !== toDelete.id));
    setToDelete(null);
  }

  const canAdd = perms.create && companies.length > 0;

  return (
    <div className="space-y-5">
      <section className={`${PANEL} flex flex-col gap-3 p-4 sm:flex-row sm:items-center`}>
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))] sm:flex"><Calculator className="h-5 w-5" /></span>
        <label className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900">Estimate a deal</span>
          <span className="block text-xs text-slate-500">Enter the yearly rent to see what each entry comes to, before any VAT.</span>
          <span className="relative mt-2 block max-w-xs">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">AED</span>
            <input inputMode="decimal" className="input h-10 !pl-12" value={rentText} onChange={(e) => setRentText(e.target.value)} placeholder="e.g. 150,000" />
          </span>
        </label>
        {canAdd && <button onClick={() => setForm({})} className="btn-primary inline-flex h-10 shrink-0 items-center justify-center gap-2"><Plus className="h-4 w-4" />Add rate or fee</button>}
      </section>

      {loading ? (
        <div className="flex justify-center py-12"><Spinner /></div>
      ) : groups.length && (companyId || records.length) ? (
        groups.map((g) => {
          const meta = g.kind ? KIND_META[g.kind] : null;
          const Icon = meta?.icon;
          return (
            <section key={g.key} className={`${PANEL} overflow-hidden`}>
              <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-3">
                {g.company ? <CompanyAvatar name={g.company.title} /> : <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta!.tone}`}><Icon className="h-4 w-4" /></span>}
                <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">
                  {g.company ? <Link href={`/modules/${PM_DIRECTORY}/${g.company.id}`} className="hover:text-[rgb(var(--accent))]">{g.company.title}</Link> : meta!.section}
                  <span className="ml-2 font-medium text-slate-400">{g.records.length}</span>
                </h3>
                {canAdd && <button onClick={() => setForm({ kind: g.kind, companyId: g.company?.id })} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[rgb(var(--accent))] transition hover:bg-[rgb(var(--accent)/0.08)]"><Plus className="h-3.5 w-3.5" />Add</button>}
              </div>
              {g.records.length ? (
                <ul className="divide-y divide-slate-100">
                  {g.records.map((r) => (
                    <CommissionRow key={r.id} record={r} showKind={!companyId} rent={showEstimate ? rent : undefined} perms={perms} onEdit={() => setForm({ record: r })} onDelete={() => setToDelete(r)} />
                  ))}
                </ul>
              ) : <p className="px-5 py-6 text-center text-sm text-slate-400">{meta?.empty}</p>}
            </section>
          );
        })
      ) : (
        <div className={`${PANEL} flex flex-col items-center px-6 py-12 text-center`}>
          <Banknote className="h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">{filtered ? 'Nothing matches your filters' : 'No commission details yet'}</p>
          <p className="mt-0.5 max-w-sm text-xs text-slate-500">{companies.length ? 'Commission rates, referral fees, agreements and payment terms are kept here.' : 'Add a management company first.'}</p>
        </div>
      )}

      {form && (
        <CommissionForm record={form.record} kind={form.kind} companyId={companyId} defaultCompanyId={form.companyId || defaultCompanyId} companies={companies} areas={areas} onClose={() => setForm(null)}
          onSaved={(record) => {
            setForm(null);
            setRecords((prev) => (prev.some((r) => r.id === record.id) ? prev.map((r) => (r.id === record.id ? record : r)) : [record, ...prev]));
          }} />
      )}
      {toDelete && <DeleteModal title={`Delete “${toDelete.title}”?`} body="This entry and its agreement files will be removed. This can't be undone." busy={deleting} onConfirm={confirmDelete} onClose={() => setToDelete(null)} />}
    </div>
  );
}

function CommissionRow({ record, showKind, rent, perms, onEdit, onDelete }: { record: PmRecord; showKind: boolean; rent?: number; perms: PmPerms; onEdit: () => void; onDelete: () => void }) {
  const d = record.data;
  const kind = kindOf(record);
  const { big, unit } = rateParts(d);
  const files: FileRef[] = Array.isArray(d.files) ? d.files : [];
  const inactive = record.status === 'Inactive';
  const amount = rent === undefined ? NaN : estimate(d, rent);
  const minimum = toNumber(d.minimum);
  return (
    <li className="group flex flex-col gap-4 px-5 py-4 transition hover:bg-slate-50/60 sm:flex-row">
      <div className={`flex shrink-0 flex-col justify-center rounded-xl px-4 py-3 sm:w-48 sm:self-start ${inactive ? 'bg-slate-100 text-slate-500' : KIND_META[kind].tone}`}>
        <span className="text-xl font-black leading-tight tracking-tight [overflow-wrap:anywhere]">{big}</span>
        <span className="text-xs font-medium opacity-80">{[unit, d.vat].filter(Boolean).join(' · ')}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <p className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{record.title}</p>
          {showKind && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${KIND_META[kind].tone}`}>{kind}</span>}
          {inactive && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">Inactive</span>}
          <ExpiryBadge date={d.expiryDate} />
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3 text-slate-400" />{d.area || 'All locations'}</span>
          <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3 text-slate-400" />{d.propertyType || 'All property types'}</span>
          {d.paidBy && <span className="inline-flex items-center gap-1"><Wallet className="h-3 w-3 text-slate-400" />Paid by {d.paidBy.toLowerCase()}</span>}
          {Number.isFinite(minimum) && minimum > 0 && <span>Minimum AED {num(minimum)}</span>}
          {d.startDate && <span>From {fmtDay(d.startDate)}</span>}
        </div>
        {(d.paymentDue || d.paymentTerms) && (
          <div className="mt-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
            <p className="flex items-center gap-1.5 font-semibold text-slate-700"><CalendarClock className="h-3.5 w-3.5 text-slate-400" />{d.paymentDue || 'Payment terms'}</p>
            {d.paymentTerms && <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{d.paymentTerms}</p>}
          </div>
        )}
        {d.notes && <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-500 [overflow-wrap:anywhere]">{d.notes}</p>}
        {files.length > 0 && <div className="mt-2.5 flex flex-wrap gap-1.5">{files.map((f) => <FileChip key={f.id} file={f} />)}</div>}
        <UpdatedStamp record={record} className="mt-2.5" />
      </div>
      <div className="flex shrink-0 items-start justify-between gap-3 sm:flex-col sm:items-end">
        {Number.isFinite(amount) && !inactive && (
          <div className="sm:text-right">
            <p className="text-[11px] text-slate-400">On AED {num(rent!)}</p>
            <p className="text-sm font-black text-slate-900">AED {num(amount)}</p>
          </div>
        )}
        <div className="flex gap-1 sm:opacity-0 sm:transition sm:focus-within:opacity-100 sm:group-hover:opacity-100 [@media(hover:none)]:!opacity-100">
          {perms.edit && <button onClick={onEdit} title="Edit" aria-label={`Edit ${record.title}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-3.5 w-3.5" /></button>}
          {perms.delete && <button onClick={onDelete} title="Delete" aria-label={`Delete ${record.title}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>}
        </div>
      </div>
    </li>
  );
}

function CommissionForm({ record, kind, companyId, defaultCompanyId, companies, areas, onClose, onSaved }: {
  record?: PmRecord; kind?: string; companyId?: string; defaultCompanyId?: string; companies: PmRecord[]; areas: string[]; onClose: () => void; onSaved: (r: PmRecord) => void;
}) {
  const [form, setForm] = useState<Record<string, any>>(() => ({
    companyId: companyId || defaultCompanyId || '', kind: kind || 'Commission', commissionTitle: '', rateType: PERCENT, rate: '', minimum: '', vat: 'Plus VAT', paidBy: '',
    area: '', propertyType: '', paymentDue: '', paymentTerms: '', startDate: '', expiryDate: '', notes: '', ...(record?.data || {}), status: record?.status || 'Active'
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const uploads = useFileUploads({ module: PM_COMMISSIONS, initial: Array.isArray(record?.data.files) ? record!.data.files : [] });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const busy = saving || uploads.uploading > 0;

  async function save() {
    const rate = toNumber(form.rate);
    const minimum = toNumber(form.minimum);
    if (!Number.isFinite(rate) || rate <= 0) { setError('Enter the rate as a number above 0.'); return; }
    if (form.rateType === PERCENT && rate > 100) { setError('A percentage can’t be above 100.'); return; }
    if (String(form.minimum ?? '').trim() && !(minimum >= 0)) { setError('Enter the minimum as a number, or leave it empty.'); return; }
    if (form.startDate && form.expiryDate && form.expiryDate < form.startDate) { setError('The agreement end date is before its start date.'); return; }
    setSaving(true);
    setError('');
    try {
      const data: Record<string, any> = { ...form, rate, minimum: Number.isFinite(minimum) ? minimum : '', files: uploads.files, companyName: companies.find((c) => c.id === form.companyId)?.title || form.companyName || '' };
      for (const k of Object.keys(data)) if (typeof data[k] === 'string') data[k] = data[k].trim();
      const res = await fetch(record ? `/api/records/${record.id}` : '/api/records', {
        method: record ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: PM_COMMISSIONS, status: data.status, data })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Could not save this entry');
      await uploads.commit(json.record.id);
      onSaved(json.record);
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  }

  const input = (name: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input className="input" disabled={saving} value={form[name] ?? ''} onChange={(e) => set(name, e.target.value)} {...extra} />;
  const select = (name: string, options: string[], empty?: string) => (
    <select className="input" disabled={saving} value={form[name] || ''} onChange={(e) => set(name, e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  return (
    <FormModal title={record ? 'Edit commission details' : 'Add commission details'} subtitle={companyId ? companies.find((c) => c.id === companyId)?.title : 'Rate, agreement and payment terms'} icon={Banknote} width="max-w-3xl"
      busy={busy} saving={saving} error={error || uploads.error} submitLabel={record ? 'Save changes' : 'Save'} onSubmit={save} onClose={onClose}>
      <div className="space-y-7">
        <div className="grid gap-3 sm:grid-cols-2">
          {([['Commission', 'What we earn on a deal'], ['Referral Fee', 'Paid for introducing a client']] as const).map(([k, hint]) => {
            const { icon: Icon, tone } = KIND_META[k];
            const active = form.kind === k;
            return (
              <button key={k} type="button" disabled={saving} aria-pressed={active} onClick={() => set('kind', k)}
                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${active ? 'border-[rgb(var(--accent))] bg-[rgb(var(--accent)/0.06)]' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span>
                <span><span className="block text-sm font-semibold text-slate-900">{k}</span><span className="block text-xs text-slate-500">{hint}</span></span>
              </button>
            );
          })}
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
          <FormLabel label="Title" required>{input('commissionTitle', { required: true, placeholder: form.kind === 'Referral Fee' ? 'e.g. Client referral' : 'e.g. New lease' })}</FormLabel>
          <FormLabel label="Status">{select('status', ['Active', 'Inactive'])}</FormLabel>
        </div>

        <FormSection icon={Percent} title="Rate">
          <div className="grid gap-4 sm:grid-cols-3">
            <FormLabel label="Calculated as">{select('rateType', COMMISSION_RATE_TYPES)}</FormLabel>
            <FormLabel label={form.rateType === PERCENT ? 'Rate (%)' : form.rateType === FIXED ? 'Amount (AED)' : 'Number of months'} required>{input('rate', { required: true, inputMode: 'decimal', placeholder: form.rateType === PERCENT ? '5' : form.rateType === FIXED ? '5,000' : '1' })}</FormLabel>
            <FormLabel label="VAT">{select('vat', COMMISSION_VAT, 'Not specified')}</FormLabel>
            <FormLabel label="Minimum (AED)" hint="optional">{input('minimum', { inputMode: 'decimal' })}</FormLabel>
            <FormLabel label="Paid by" className="sm:col-span-2">{select('paidBy', COMMISSION_PAYERS, 'Not specified')}</FormLabel>
          </div>
        </FormSection>

        <FormSection icon={MapPin} title="Applies to">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormLabel label="Location">
              {input('area', { list: 'pm-commission-areas', placeholder: 'All locations' })}
              <datalist id="pm-commission-areas">{areas.map((a) => <option key={a} value={a} />)}</datalist>
            </FormLabel>
            <FormLabel label="Property type">{select('propertyType', PROPERTY_TYPES, 'All property types')}</FormLabel>
          </div>
        </FormSection>

        <FormSection icon={CalendarClock} title="Payment terms">
          <div className="space-y-4">
            <FormLabel label="When it is paid">
              {input('paymentDue', { list: 'pm-commission-due', placeholder: 'e.g. When the first cheque clears' })}
              <datalist id="pm-commission-due">{PAYMENT_DUE.map((p) => <option key={p} value={p} />)}</datalist>
            </FormLabel>
            <FormLabel label="Payment terms"><textarea rows={3} className="input resize-y" disabled={saving} value={form.paymentTerms || ''} onChange={(e) => set('paymentTerms', e.target.value)} placeholder="Invoice requirements, split payments, clawback on cancellation..." /></FormLabel>
          </div>
        </FormSection>

        <FormSection icon={FileSignature} title="Commission agreement">
          <div className="space-y-4">
            <FileDropzone uploads={uploads} accept={DOC_FILE_ACCEPT} hint="Excel, CSV, PDF, Word, JPG or PNG — up to 10 MB each" disabled={saving} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormLabel label="Start date">{input('startDate', { type: 'date' })}</FormLabel>
              <FormLabel label="End date">{input('expiryDate', { type: 'date' })}</FormLabel>
            </div>
            <FormLabel label="Notes"><textarea rows={2} className="input resize-y" disabled={saving} value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} /></FormLabel>
          </div>
        </FormSection>
      </div>
    </FormModal>
  );
}
