'use client';

import { BUSINESS_CENTRES, ModuleConfig, moduleMap } from '@/lib/modules';
import { currency, fmtDate, toDatetimeLocal, fromDatetimeLocal, isReminderDue } from '@/lib/utils';
import { Spinner } from '@/components/ui/Spinner';
import { Combobox } from '@/components/ui/Combobox';
import { SortSelect, useSortOrder } from '@/components/ui/SortSelect';
import { sortOptions, sortRecords } from '@/lib/sort';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { InvoiceForm } from '@/components/InvoiceForm';
import { QuotationForm } from '@/components/QuotationForm';
import { ImportModal } from '@/components/ImportModal';
import { IMPORTABLE_MODULES } from '@/lib/import-modules';
import { MaintenanceDetail } from '@/components/MaintenanceDetail';
import { RecordPaymentModal } from '@/components/RecordPaymentModal';
import { ScanButton } from '@/components/ScanButton';
import { OutboundChequeOverview } from '@/components/OutboundChequeOverview';
import { AlertTriangle, Bell, Check, CreditCard, Download, Eye, EyeOff, FileText, Plus, RefreshCw, Send, Trash2, Upload, X as XIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.04 2c-5.52 0-10 4.48-10 10 0 1.76.46 3.48 1.34 5L2 22l5.14-1.35A9.96 9.96 0 0 0 12.04 22c5.52 0 10-4.48 10-10s-4.48-10-10-10Zm0 18.2a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.05.8.81-2.97-.2-.3a8.2 8.2 0 1 1 6.92 3.8Zm4.5-6.14c-.25-.12-1.46-.72-1.68-.8-.23-.08-.4-.12-.56.12-.17.25-.64.8-.79.96-.14.17-.29.19-.54.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.7-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.12-.15.16-.25.24-.42.08-.17.04-.31-.02-.43-.06-.12-.56-1.36-.77-1.86-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.57.12.17 1.75 2.68 4.25 3.75.59.26 1.06.41 1.42.53.6.19 1.14.16 1.57.1.48-.07 1.46-.6 1.67-1.17.21-.58.21-1.07.14-1.17-.06-.11-.23-.17-.48-.29Z" />
    </svg>
  );
}

type RecordRow = {
  id: string;
  title: string;
  status: string;
  module: string;
  data: Record<string, any>;
  viewCount?: number;
  viewedAt?: string;
  createdAt: string;
};

type FileRef = { id: string; name: string; mimeType: string };

function isFileRef(v: unknown): v is FileRef {
  return typeof v === 'object' && v !== null && 'id' in v && 'name' in v;
}

const MIME_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg,.jpeg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif'
};
const DEFAULT_ACCEPT = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function acceptAttr(accept?: string[]) {
  return (accept || DEFAULT_ACCEPT).map((m) => MIME_EXT[m] || '').filter(Boolean).join(',');
}

function acceptHint(accept?: string[]) {
  if (!accept) return 'PDF, JPG, PNG, WebP — max 10 MB';
  return `${accept.map((m) => MIME_EXT[m]?.split(',')[0]?.slice(1).toUpperCase() || m).join(', ')} — max 10 MB`;
}

function valueFor(row: RecordRow, key: string) {
  if (key === 'status') return row.status;
  if (key === 'viewCount') return row.viewCount || 0;
  const value = row.data?.[key];
  if (isFileRef(value)) return value.name;
  if (key.toLowerCase().includes('amount') || key.toLowerCase().includes('rate') || key.toLowerCase().includes('charge') || key === 'budget') return currency(value || 0);
  if (key.toLowerCase().includes('date') || key.toLowerCase().includes('at')) return fmtDate(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && value.length > 40) return `${value.slice(0, 40)}…`;
  return value || '—';
}

function TableSkeleton({ cols }: { cols: number }) {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <tr key={i} className="border-b border-slate-100">
          <td className="px-5 py-4">
            <div className="space-y-2">
              <div className="skeleton h-3.5 w-36" style={{ animationDelay: `${i * 80}ms` }} />
              <div className="skeleton h-2.5 w-24" style={{ animationDelay: `${i * 80 + 40}ms` }} />
            </div>
          </td>
          {Array.from({ length: cols }).map((_, j) => (
            <td key={j} className="px-5 py-4">
              <div className="skeleton h-3.5 w-20" style={{ animationDelay: `${i * 80 + j * 20}ms` }} />
            </td>
          ))}
          <td className="px-5 py-4 text-right">
            <div className="ml-auto flex justify-end gap-2">
              <div className="skeleton h-8 w-8" style={{ animationDelay: `${i * 80}ms` }} />
              <div className="skeleton h-8 w-8" style={{ animationDelay: `${i * 80 + 20}ms` }} />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

export function ModulePage({ slug, canInvoice = true }: { slug: string; canInvoice?: boolean }) {
  const module = moduleMap[slug]!;
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<Record<string, boolean>>({});
  const [transferring, setTransferring] = useState<Record<string, boolean>>({});
  const [confirmTransferRow, setConfirmTransferRow] = useState<RecordRow | null>(null);
  const [transferError, setTransferError] = useState('');
  const [invoiceFromBookingRow, setInvoiceFromBookingRow] = useState<RecordRow | null>(null);
  const [invoiceFromQuoteRow, setInvoiceFromQuoteRow] = useState<RecordRow | null>(null);
  const [quoteFromLeadRow, setQuoteFromLeadRow] = useState<RecordRow | null>(null);
  const [recordPaymentRow, setRecordPaymentRow] = useState<RecordRow | null>(null);
  const [sendingEmail, setSendingEmail] = useState<Record<string, boolean>>({});
  const [emailSendError, setEmailSendError] = useState<Record<string, string>>({});
  const [chequeActionLoading, setChequeActionLoading] = useState<Record<string, boolean>>({});
  const [chequeActionError, setChequeActionError] = useState<Record<string, string>>({});
  const [confirmReminder, setConfirmReminder] = useState<{ url: string; key: string; title: string; description: string } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editing, setEditing] = useState<RecordRow | null>(null);
  const [query, setQuery] = useState('');
  // Clients / Tenants only: narrow the list to one business centre building.
  const [locationFilter, setLocationFilter] = useState('');
  const [sortOrder, setSortOrder] = useSortOrder(slug);
  const [form, setForm] = useState<Record<string, any>>({ status: module.defaultStatus || module.statuses[0] || 'New' });
  const [dynamicRecords, setDynamicRecords] = useState<Record<string, RecordRow[]>>({});
  const [showPassword, setShowPassword] = useState<Record<string, boolean>>({});
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/records?module=${module.slug}`);
    const json = await res.json();
    setRows(json.records || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, [module.slug]);

  useEffect(() => {
    const sourced = module.fields.filter((f) => f.optionsSource);
    sourced.forEach(async (field) => {
      const res = await fetch(`/api/records?module=${field.optionsSource}`);
      const json = await res.json();
      setDynamicRecords((d) => ({ ...d, [field.name]: json.records || [] }));
    });
  }, [module.slug]);

  function optionsFor(field: NonNullable<typeof module.fields>[number]) {
    const records = dynamicRecords[field.name] || [];
    if (!field.optionsSource) return field.options?.map((o) => ({ value: o, label: o })) || [];
    if (field.optionsValueField) {
      const seen = new Set<string>();
      const out: { value: string; label: string; detail?: string }[] = [];
      for (const r of records) {
        const v = String(r.data?.[field.optionsValueField] || '');
        if (!v || seen.has(v)) continue;
        seen.add(v);
        const owner = field.optionsValueField === 'companyName' ? '' : r.data?.clientName;
        const detail = [owner, r.data?.contactName, r.data?.email || r.data?.telephone].filter(Boolean).join(' • ');
        out.push({ value: v, label: v, detail: detail || undefined });
      }
      return sortOptions(out);
    }
    return sortOptions(records.map((r) => ({ value: r.id, label: r.title })));
  }

  function handleSelectChange(field: NonNullable<typeof module.fields>[number], value: string) {
    const next = { ...form, [field.name]: value };
    if (field.autofill) {
      const records = dynamicRecords[field.name] || [];
      const match = field.optionsValueField
        ? records.find((r) => String(r.data?.[field.optionsValueField!] || '') === value)
        : records.find((r) => r.id === value);
      if (match) next[field.autofill.targetField] = match.data?.[field.autofill.sourceDataField] || '';
    }
    setForm(next);
  }

  function handleFieldChange(field: NonNullable<typeof module.fields>[number], value: string) {
    const next = { ...form, [field.name]: value };
    if (module.slug === 'contracts' && field.name === 'endDate' && value) {
      const end = new Date(value);
      if (!Number.isNaN(end.getTime())) {
        const renewal = new Date(end);
        renewal.setUTCMonth(renewal.getUTCMonth() - 3);
        next.renewalReminderAt = renewal.toISOString().slice(0, 10);
        next.expiryReminderAt = value;
      }
    }
    setForm(next);
  }

  const filtered = useMemo(() => sortRecords(
    rows.filter((row) =>
      (!locationFilter || (locationFilter === '__none' ? !row.data?.businessCentre : row.data?.businessCentre === locationFilter)) &&
      JSON.stringify(row).toLowerCase().includes(query.toLowerCase())
    ),
    sortOrder,
    (row) => row.title || '',
    (row) => row.createdAt
  ), [rows, query, sortOrder, locationFilter]);

  function startCreate() {
    setEditing(null);
    const defaults: Record<string, any> = { status: module.defaultStatus || module.statuses[0] || 'New' };
    for (const f of module.fields) if (f.type === 'datetime') defaults[f.name] = new Date().toISOString();
    setForm(defaults);
    setShowForm(true);
  }

  function startEdit(row: RecordRow) {
    setEditing(row);
    const data = { ...row.data };
    for (const field of module.fields) {
      if (field.type === 'file-multi' && data[field.name] && !Array.isArray(data[field.name])) {
        data[field.name] = isFileRef(data[field.name]) ? [data[field.name]] : [];
      }
    }
    setForm({ ...data, status: row.status });
    setShowForm(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const method = editing ? 'PUT' : 'POST';
    const url = editing ? `/api/records/${editing.id}` : '/api/records';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ module: module.slug, status: form.status, data: form })
    });
    setSaving(false);
    if (!res.ok) {
      alert((await res.json()).message || 'Save failed');
      return;
    }
    if (!editing) {
      const { record } = await res.json();
      const fileRefs = Object.values(form).flatMap((v) => (Array.isArray(v) ? v.filter(isFileRef) : isFileRef(v) ? [v] : []));
      await Promise.allSettled(
        fileRefs.map((ref) =>
          fetch(`/api/files/${ref.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recordId: record.id })
          })
        )
      );
    }
    setShowForm(false);
    await load();
  }

  async function handleFileRemove(fieldName: string, fileId: string) {
    await fetch(`/api/files/${fileId}`, { method: 'DELETE' });
    setForm((f) => ({ ...f, [fieldName]: null }));
  }

  async function handleFileUpload(fieldName: string, file: File) {
    setUploading((u) => ({ ...u, [fieldName]: true }));
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('module', module.slug);
      fd.append('field', fieldName);
      if (editing) fd.append('recordId', editing.id);
      const res = await fetch('/api/files/upload', { method: 'POST', body: fd });
      let json: any = {};
      try { json = await res.json(); } catch { /* non-JSON body */ }
      if (!res.ok) { alert(json.message || `Upload failed (${res.status})`); return; }
      setForm((f) => ({ ...f, [fieldName]: { id: json.file.id, name: json.file.originalName, mimeType: json.file.mimeType } }));
    } catch (err: any) {
      alert(err?.message || 'Upload failed');
    } finally {
      setUploading((u) => ({ ...u, [fieldName]: false }));
    }
  }

  async function handleMultiFileRemove(fieldName: string, fileId: string) {
    await fetch(`/api/files/${fileId}`, { method: 'DELETE' });
    setForm((f) => ({ ...f, [fieldName]: (f[fieldName] || []).filter((ref: FileRef) => ref.id !== fileId) }));
  }

  async function handleMultiFileUpload(fieldName: string, files: FileList | File[]) {
    setUploading((u) => ({ ...u, [fieldName]: true }));
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('module', module.slug);
        fd.append('field', fieldName);
        if (editing) fd.append('recordId', editing.id);
        const res = await fetch('/api/files/upload', { method: 'POST', body: fd });
        let json: any = {};
        try { json = await res.json(); } catch { /* non-JSON body */ }
        if (!res.ok) { alert(json.message || `Upload failed (${res.status})`); continue; }
        const ref = { id: json.file.id, name: json.file.originalName, mimeType: json.file.mimeType };
        setForm((f) => ({ ...f, [fieldName]: [...(f[fieldName] || []), ref] }));
      }
    } catch (err: any) {
      alert(err?.message || 'Upload failed');
    } finally {
      setUploading((u) => ({ ...u, [fieldName]: false }));
    }
  }

  async function remove(id: string) {
    if (!confirm('Delete this record?')) return;
    await fetch(`/api/records/${id}`, { method: 'DELETE' });
    await load();
  }

  function transferToQuote(row: RecordRow) {
    setTransferError('');
    setConfirmTransferRow(row);
  }

  async function doTransfer() {
    if (!confirmTransferRow) return;
    const row = confirmTransferRow;
    setTransferring((t) => ({ ...t, [row.id]: true }));
    setTransferError('');
    try {
      const res = await fetch('/api/records/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: row.id })
      });
      const json = await res.json();
      if (!res.ok) { setTransferError(json.message || 'Transfer failed'); return; }
      setConfirmTransferRow(null);
      await load();
    } finally {
      setTransferring((t) => ({ ...t, [row.id]: false }));
    }
  }

  async function sendInvoiceEmailFor(invoiceId: string, key: string) {
    return sendDocumentEmailFor('invoices', invoiceId, key);
  }

  async function sendDocumentEmailFor(kind: 'invoices' | 'quotes' | 'contracts', id: string, key: string) {
    return sendReminderEmailFor(`/api/${kind}/${id}/email`, key);
  }

  async function sendReminderEmailFor(url: string, key: string) {
    setSendingEmail((s) => ({ ...s, [key]: true }));
    setEmailSendError((e) => ({ ...e, [key]: '' }));
    try {
      const res = await fetch(url, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) { setEmailSendError((e) => ({ ...e, [key]: json.message || 'Failed to send' })); return false; }
      await load();
      return true;
    } finally {
      setSendingEmail((s) => ({ ...s, [key]: false }));
    }
  }

  async function sendConfirmedReminder() {
    if (!confirmReminder) return;
    const ok = await sendReminderEmailFor(confirmReminder.url, confirmReminder.key);
    if (ok) setConfirmReminder(null);
  }

  async function setChequeDeferralDecision(row: RecordRow, decision: 'Approved' | 'Rejected') {
    setChequeActionLoading((s) => ({ ...s, [row.id]: true }));
    setChequeActionError((e) => ({ ...e, [row.id]: '' }));
    try {
      const res = await fetch(`/api/records/${row.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: 'cheques', status: row.status, data: { ...row.data, deferralStatus: decision } })
      });
      if (!res.ok) {
        const json = await res.json();
        setChequeActionError((e) => ({ ...e, [row.id]: json.message || 'Failed to update' }));
        return;
      }
      await load();
    } finally {
      setChequeActionLoading((s) => ({ ...s, [row.id]: false }));
    }
  }

  async function convertChequeToInvoice(row: RecordRow) {
    setChequeActionLoading((s) => ({ ...s, [row.id]: true }));
    setChequeActionError((e) => ({ ...e, [row.id]: '' }));
    try {
      const res = await fetch(`/api/cheques/${row.id}/convert-to-invoice`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok && res.status !== 207) { setChequeActionError((e) => ({ ...e, [row.id]: json.message || 'Failed to create invoice' })); return; }
      if (res.status === 207) setChequeActionError((e) => ({ ...e, [row.id]: json.message }));
      await load();
    } finally {
      setChequeActionLoading((s) => ({ ...s, [row.id]: false }));
    }
  }

  function exportCsv() {
    const headings = ['title', 'status', ...module.tableFields, 'createdAt'];
    const csv = [headings.join(',')].concat(filtered.map((row) => headings.map((h) => `"${String(valueFor(row, h)).replaceAll('"', '""')}"`).join(','))).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${module.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (module.systemOnly) return <SystemModule module={module} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-[rgb(var(--accent))]">{module.group}</p>
          <h1 className="mt-1 text-2xl font-black sm:text-3xl">{module.title}</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-500">{module.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} className="input w-full sm:w-64" placeholder="Search records..." />
          {module.slug === 'clients' && (
            <select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)} className="input w-full sm:w-52" aria-label="Business centre location">
              <option value="">All Locations</option>
              {BUSINESS_CENTRES.map((b) => <option key={b} value={b}>{b}</option>)}
              <option value="__none">No location set</option>
            </select>
          )}
          <SortSelect value={sortOrder} onChange={setSortOrder} />
          <button onClick={load} disabled={loading} className="btn-secondary flex items-center gap-2">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button onClick={exportCsv} className="btn-secondary"><Download className="mr-2 inline h-4 w-4" /><span className="hidden sm:inline">Export</span></button>
          {IMPORTABLE_MODULES.includes(module.slug) && (
            <button onClick={() => setShowImport(true)} className="btn-secondary"><Upload className="mr-2 inline h-4 w-4" /><span className="hidden sm:inline">Import</span></button>
          )}
          <button onClick={startCreate} className="btn-primary"><Plus className="mr-2 inline h-4 w-4" />Add {module.singular}</button>
        </div>
      </div>

      {module.slug === 'outbound-cheques' && !showForm && !loading && (
        <OutboundChequeOverview rows={rows} onOpen={startEdit} />
      )}

      {showForm && module.slug === 'invoices' && (
        <InvoiceForm existing={editing} onClose={() => setShowForm(false)} onSaved={load} />
      )}

      {showForm && module.slug === 'quotations' && (
        <QuotationForm existing={editing} onClose={() => setShowForm(false)} onSaved={load} />
      )}

      {showForm && module.slug === 'maintenance' && editing && (
        <MaintenanceDetail ticket={editing} mode="admin" onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); load(); }} />
      )}

      {showForm && module.slug !== 'invoices' && module.slug !== 'quotations' && !(module.slug === 'maintenance' && editing) && (
        <div className="card p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-bold">{editing ? 'Edit' : 'Add'} {module.singular}</h2>
            <button onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
          </div>
          <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="label">Status</label>
              <select className="input" disabled={saving} value={form.status || ''} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {module.statuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            {module.fields
              .filter((field) => !(field.hideWhen && Boolean(form[field.hideWhen.field]) === Boolean(field.hideWhen.notEmpty)))
              .filter((field) => !field.showWhen || form[field.showWhen.field] === field.showWhen.equals)
              .map((field) => (
              <div key={field.name} className={`min-w-0${field.colSpan === 2 ? ' md:col-span-2' : ''}${field.newRow ? ' md:col-start-1' : ''}`}>
                <label className="label">{field.label}{field.required ? ' *' : ''}</label>
                {field.type === 'textarea' ? (
                  <textarea className="input min-h-28" disabled={saving} value={form[field.name] || ''} onChange={(e) => setForm({ ...form, [field.name]: e.target.value })} required={field.required} placeholder={field.placeholder} />
                ) : field.type === 'select' && field.optionsSource && field.optionsValueField ? (
                  <Combobox
                    value={form[field.name] || ''}
                    onChange={(v) => handleSelectChange(field, v)}
                    options={optionsFor(field)}
                    disabled={saving}
                    required={field.required}
                    placeholder={field.placeholder}
                  />
                ) : field.type === 'select' ? (
                  <select className="input" disabled={saving} value={form[field.name] || ''} onChange={(e) => handleSelectChange(field, e.target.value)} required={field.required}>
                    <option value="">Select...</option>
                    {optionsFor(field).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                ) : field.type === 'checkbox' ? (
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-sm"><input type="checkbox" disabled={saving} checked={Boolean(form[field.name])} onChange={(e) => setForm({ ...form, [field.name]: e.target.checked })} /> Yes</label>
                ) : field.type === 'checkbox-group' ? (
                  <div className="flex flex-wrap gap-3">
                    {field.groupFields?.map((gf) => (
                      <label key={gf.name} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                        <input type="checkbox" disabled={saving} checked={Boolean(form[gf.name])} onChange={(e) => setForm({ ...form, [gf.name]: e.target.checked })} />
                        {gf.label}
                      </label>
                    ))}
                  </div>
                ) : field.type === 'file' ? (
                  (() => {
                    const val = form[field.name];
                    const ref = isFileRef(val) ? val : null;
                    const isImg = ref?.mimeType?.startsWith('image/');
                    const isPdf = ref?.mimeType === 'application/pdf';
                    if (ref) return (
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                        {isImg && (
                          <button type="button" onClick={() => setLightbox({ src: `/api/files/${ref.id}`, alt: ref.name })} className="block w-full">
                            <img src={`/api/files/${ref.id}`} alt={ref.name} className="max-h-52 w-full object-contain p-2" />
                          </button>
                        )}
                        {isPdf && <iframe src={`/api/files/${ref.id}`} title={ref.name} className="h-52 w-full border-0" />}
                        <div className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2">
                          <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                          <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{ref.name}</span>
                          <a href={`/api/files/${ref.id}?download=true`} className="btn-secondary px-2 py-1 text-xs">Download</a>
                          <button type="button" disabled={saving} onClick={() => handleFileRemove(field.name, ref.id)} className="text-xs font-medium text-red-500 hover:text-red-700">Remove</button>
                        </div>
                      </div>
                    );
                    if (uploading[field.name]) return (
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <Spinner size="sm" color="muted" />
                        <span className="text-sm text-slate-500">Uploading…</span>
                      </div>
                    );
                    const uploadBox = (
                      <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 p-6 text-center transition hover:border-[rgb(var(--accent))]">
                        <Upload className="h-7 w-7 text-slate-400" />
                        <div>
                          <p className="text-sm font-medium text-slate-600">Click to upload</p>
                          <p className="mt-0.5 text-xs text-slate-400">{acceptHint(field.accept)}</p>
                        </div>
                        <input type="file" className="sr-only" accept={acceptAttr(field.accept)} disabled={saving}
                          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(field.name, f); }} />
                      </label>
                    );
                    if (!field.scan) return uploadBox;
                    return (
                      <div className="space-y-2">
                        {uploadBox}
                        <ScanButton label={field.label} disabled={saving} onScanned={(f) => handleFileUpload(field.name, f)} />
                      </div>
                    );
                  })()
                ) : field.type === 'file-multi' ? (
                  (() => {
                    const raw = form[field.name];
                    const refs: FileRef[] = Array.isArray(raw) ? raw : isFileRef(raw) ? [raw] : [];
                    return (
                      <div className="space-y-3">
                        {refs.length > 0 && (
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {refs.map((ref) => {
                              const isImg = ref.mimeType?.startsWith('image/');
                              return (
                                <div key={ref.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                                  {isImg ? (
                                    <button type="button" onClick={() => setLightbox({ src: `/api/files/${ref.id}`, alt: ref.name })} className="block h-24 w-full">
                                      <img src={`/api/files/${ref.id}`} alt={ref.name} className="h-24 w-full object-cover" />
                                    </button>
                                  ) : (
                                    <a href={`/api/files/${ref.id}?download=true`} className="flex h-24 items-center justify-center"><FileText className="h-8 w-8 text-slate-400" /></a>
                                  )}
                                  <div className="flex items-center gap-1 border-t border-slate-200 bg-white px-2 py-1.5">
                                    <a href={`/api/files/${ref.id}?download=true`} className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700 hover:underline">{ref.name}</a>
                                    <button type="button" disabled={saving} onClick={() => handleMultiFileRemove(field.name, ref.id)} className="text-xs font-medium text-red-500 hover:text-red-700">Remove</button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {uploading[field.name] ? (
                          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <Spinner size="sm" color="muted" />
                            <span className="text-sm text-slate-500">Uploading…</span>
                          </div>
                        ) : (
                          <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 p-6 text-center transition hover:border-[rgb(var(--accent))]">
                            <Upload className="h-7 w-7 text-slate-400" />
                            <div>
                              <p className="text-sm font-medium text-slate-600">Click to add files</p>
                              <p className="mt-0.5 text-xs text-slate-400">PDF, JPG, PNG, WebP, GIF — max 10 MB each</p>
                            </div>
                            <input type="file" multiple className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.webp,.gif" disabled={saving}
                              onChange={(e) => { const f = e.target.files; if (f && f.length) handleMultiFileUpload(field.name, f); }} />
                          </label>
                        )}
                        {field.scan && !uploading[field.name] && (
                          <ScanButton label={field.label} disabled={saving} onScanned={(f) => handleMultiFileUpload(field.name, [f])} />
                        )}
                      </div>
                    );
                  })()
                ) : field.type === 'password' ? (
                  <div className="relative">
                    <input className="input pr-10" disabled={saving} type={showPassword[field.name] ? 'text' : 'password'} value={form[field.name] || ''} onChange={(e) => setForm({ ...form, [field.name]: e.target.value })} required={field.required} placeholder={field.placeholder} />
                    <button type="button" tabIndex={-1} onClick={() => setShowPassword((s) => ({ ...s, [field.name]: !s[field.name] }))} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                      {showPassword[field.name] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                ) : field.type === 'datetime' ? (
                  <input className="input" disabled={saving} type="datetime-local" value={toDatetimeLocal(form[field.name])} onChange={(e) => setForm({ ...form, [field.name]: fromDatetimeLocal(e.target.value) })} required={field.required} />
                ) : (
                  <input className="input" disabled={saving} type={field.type === 'money' ? 'number' : field.type} step={field.type === 'money' ? '0.01' : undefined} value={form[field.name] || ''} onChange={(e) => handleFieldChange(field, e.target.value)} required={field.required} placeholder={field.placeholder} />
                )}
              </div>
            ))}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end md:col-span-2">
              <button type="button" onClick={() => setShowForm(false)} disabled={saving} className="btn-secondary w-full sm:w-auto">Cancel</button>
              <button className="btn-primary flex w-full items-center justify-center gap-2 sm:w-auto sm:min-w-[120px]" disabled={saving}>
                {saving ? <><Spinner size="sm" color="white" /><span>Saving...</span></> : `Save ${module.singular}`}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-5">
          <h2 className="font-bold">{module.title} Records</h2>
          <p className="text-sm text-slate-500">Showing {filtered.length} of {rows.length} records.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3 whitespace-nowrap">Title</th>
                {module.tableFields.map((field) => <th key={field} className="px-5 py-3 whitespace-nowrap">{field.replace(/([A-Z])/g, ' $1')}</th>)}
                <th className="px-5 py-3 whitespace-nowrap text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <TableSkeleton cols={module.tableFields.length} /> : filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4 align-top font-semibold"><span className="cell-text-wide min-w-[11rem]">{row.title}</span><p className="whitespace-nowrap text-xs font-normal text-slate-400">{fmtDate(row.createdAt)}</p></td>
                  {module.tableFields.map((field) => (
                    <td key={field} className="px-5 py-4 align-top">
                      {field === 'status' ? <span className="status-pill whitespace-nowrap bg-orange-50 text-orange-700">{row.status}</span>
                        : ((field === 'invoiceNumber' && row.data.importedInvoiceNumber) || (field === 'quoteNumber' && row.data.importedQuoteNumber)) ? <span title={`Uploaded as ${row.data.importedInvoiceNumber || row.data.importedQuoteNumber}`} className="cursor-help whitespace-nowrap underline decoration-dotted underline-offset-4">{valueFor(row, field)}</span>
                        : <span className="cell-text">{valueFor(row, field)}</span>}
                    </td>
                  ))}
                  <td className="px-5 py-4 whitespace-nowrap text-right">
                    {module.slug === 'leads' && (
                      <button
                        onClick={() => transferToQuote(row)}
                        disabled={row.status === 'Transferred to Quotation' || transferring[row.id]}
                        title="Transfer to Quotation"
                        className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Send className="inline h-3.5 w-3.5 mr-1" />
                        {transferring[row.id] ? 'Transferring…' : 'Transfer to Quote'}
                      </button>
                    )}
                    {module.slug === 'web-form-leads' && (
                      <button
                        onClick={() => setQuoteFromLeadRow(row)}
                        title="Create Quotation"
                        className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                      >
                        <FileText className="inline h-3.5 w-3.5 mr-1" />
                        Create Quotation
                      </button>
                    )}
                    {module.slug === 'meeting-room-bookings' && canInvoice && (
                      row.data.invoiceId ? (
                        <span className="mr-2 inline-flex flex-col items-end">
                          <button
                            onClick={() => sendInvoiceEmailFor(row.data.invoiceId, row.id)}
                            disabled={sendingEmail[row.id]}
                            title="Resend Invoice Email"
                            className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <FileText className="inline h-3.5 w-3.5 mr-1" />
                            {sendingEmail[row.id] ? 'Sending…' : 'Resend Invoice'}
                          </button>
                          {emailSendError[row.id] && <span className="mt-0.5 text-[11px] font-medium text-red-600">{emailSendError[row.id]}</span>}
                        </span>
                      ) : !row.data.email ? (
                        <span className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-400" title="This booking has no email on file">No Email</span>
                      ) : (
                        <button
                          onClick={() => setInvoiceFromBookingRow(row)}
                          title="Create Invoice"
                          className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                        >
                          <FileText className="inline h-3.5 w-3.5 mr-1" />
                          Create Invoice
                        </button>
                      )
                    )}
                    {module.slug === 'invoices' && (
                      <a
                        href={`/api/invoices/${row.id}/pdf`}
                        download
                        title="Download Invoice PDF"
                        className="mr-2 inline-block rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Download className="inline h-3.5 w-3.5 mr-1" />
                        PDF
                      </a>
                    )}
                    {module.slug === 'invoices' && row.data.email && (
                      <span className="mr-2 inline-flex flex-col items-end">
                        <button
                          onClick={() => sendInvoiceEmailFor(row.id, row.id)}
                          disabled={sendingEmail[row.id]}
                          title={row.data.invoiceEmailSentAt ? 'Resend Invoice Email' : 'Send Invoice Email'}
                          className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Send className="inline h-3.5 w-3.5 mr-1" />
                          {sendingEmail[row.id] ? 'Sending…' : row.data.invoiceEmailSentAt ? 'Resend Email' : 'Send Email'}
                        </button>
                        {emailSendError[row.id] && <span className="mt-0.5 text-[11px] font-medium text-red-600">{emailSendError[row.id]}</span>}
                      </span>
                    )}
                    {module.slug === 'invoices' && !['Paid', 'Cancelled'].includes(row.status) && (
                      <button
                        onClick={() => setRecordPaymentRow(row)}
                        title={row.status === 'Part Paid' ? `Record Payment — balance due ${currency(Math.max(Number(row.data.total ?? row.data.amount ?? 0) - Number(row.data.amountPaid ?? 0), 0))}` : 'Record Payment'}
                        className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-green-600 hover:bg-green-50"
                      >
                        <CreditCard className="inline h-3.5 w-3.5 mr-1" />
                        {row.status === 'Part Paid' ? 'Record Balance' : 'Record Payment'}
                      </button>
                    )}
                    {module.slug === 'payments' && (
                      <span className="mr-1 inline-flex flex-col items-end">
                        <span className="flex flex-wrap justify-end gap-1">
                          <a
                            href={`/api/payments/${row.id}/receipt`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Download Receipt PDF"
                            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </a>
                          {row.data.email && (
                            <button
                              onClick={() => setConfirmReminder({ url: `/api/payments/${row.id}/receipt-email`, key: row.id, title: row.data.receiptEmailSentAt ? 'Resend Receipt Email' : 'Send Receipt Email', description: `Send the payment receipt email for ${row.title}?` })}
                              disabled={sendingEmail[row.id]}
                              title={row.data.receiptEmailSentAt ? 'Resend Receipt Email' : 'Send Receipt Email'}
                              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-green-600 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              {sendingEmail[row.id] ? <Spinner size="sm" color="muted" /> : <Send className="h-3.5 w-3.5" />}
                              {row.data.receiptEmailSentAt ? 'Resend' : 'Email'}
                            </button>
                          )}
                        </span>
                        {emailSendError[row.id] && <span className="mt-0.5 max-w-[140px] whitespace-normal text-right text-[11px] font-medium text-red-600">{emailSendError[row.id]}</span>}
                      </span>
                    )}
                    {module.slug === 'quotations' && row.data.email && (
                      <span className="mr-2 inline-flex flex-col items-end">
                        <button
                          onClick={() => sendDocumentEmailFor('quotes', row.id, row.id)}
                          disabled={sendingEmail[row.id]}
                          title={row.data.quoteEmailSentAt ? 'Resend Quotation Email' : 'Send Quotation Email'}
                          className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Send className="inline h-3.5 w-3.5 mr-1" />
                          {sendingEmail[row.id] ? 'Sending…' : row.data.quoteEmailSentAt ? 'Resend Email' : 'Send Email'}
                        </button>
                        {emailSendError[row.id] && <span className="mt-0.5 text-[11px] font-medium text-red-600">{emailSendError[row.id]}</span>}
                      </span>
                    )}
                    {module.slug === 'contracts' && row.data.email && (
                      <span className="mr-2 inline-flex flex-col items-end">
                        <button
                          onClick={() => sendDocumentEmailFor('contracts', row.id, row.id)}
                          disabled={sendingEmail[row.id]}
                          title={row.data.contractEmailSentAt ? 'Resend Contract Email' : 'Send Contract Email'}
                          className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Send className="inline h-3.5 w-3.5 mr-1" />
                          {sendingEmail[row.id] ? 'Sending…' : row.data.contractEmailSentAt ? 'Resend Contract' : 'Send Contract'}
                        </button>
                        {emailSendError[row.id] && <span className="mt-0.5 text-[11px] font-medium text-red-600">{emailSendError[row.id]}</span>}
                      </span>
                    )}
                    {module.slug === 'contracts' && row.data.email && !['Renewed', 'Expired', 'Cancelled'].includes(row.status) && isReminderDue(row.data.renewalReminderAt, 0) && (
                      <button
                        onClick={() => setConfirmReminder({ url: `/api/contracts/${row.id}/renewal-reminder`, key: `${row.id}-renewal`, title: 'Send Renewal Reminder', description: `Send the renewal reminder email for ${row.title}?` })}
                        disabled={sendingEmail[`${row.id}-renewal`]}
                        title={row.data.renewalReminderEmailSentAt ? 'Resend Renewal Reminder' : 'Send Renewal Reminder'}
                        className="mr-1 rounded-lg p-2 text-amber-600 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {sendingEmail[`${row.id}-renewal`] ? <Spinner size="sm" color="muted" /> : <Bell className="h-4 w-4" />}
                      </button>
                    )}
                    {module.slug === 'contracts' && row.data.email && !['Renewed', 'Expired', 'Cancelled'].includes(row.status) && isReminderDue(row.data.expiryReminderAt, 0) && (
                      <button
                        onClick={() => setConfirmReminder({ url: `/api/contracts/${row.id}/expiry-reminder`, key: `${row.id}-expiry`, title: 'Send Expiry Reminder', description: `Send the expiry reminder email for ${row.title}?` })}
                        disabled={sendingEmail[`${row.id}-expiry`]}
                        title={row.data.expiryReminderEmailSentAt ? 'Resend Expiry Reminder' : 'Send Expiry Reminder'}
                        className="mr-1 rounded-lg p-2 text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {sendingEmail[`${row.id}-expiry`] ? <Spinner size="sm" color="muted" /> : <AlertTriangle className="h-4 w-4" />}
                      </button>
                    )}
                    {module.slug === 'cheques' && row.data.email && !['Deposited', 'Paid By Bank Transfer', 'Paid By Cash', 'Returned'].includes(row.status) && isReminderDue(row.data.chequeDate, 20) && (
                      <button
                        onClick={() => setConfirmReminder({ url: `/api/cheques/${row.id}/deposit-notice`, key: `${row.id}-notice`, title: 'Send Deposit Notice', description: `Send the 20-day deposit notice email for this cheque (${row.title})?` })}
                        disabled={sendingEmail[`${row.id}-notice`]}
                        title={row.data.depositNoticeEmailSentAt ? 'Resend Deposit Notice' : 'Send Deposit Notice'}
                        className="mr-1 rounded-lg p-2 text-amber-600 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {sendingEmail[`${row.id}-notice`] ? <Spinner size="sm" color="muted" /> : <Bell className="h-4 w-4" />}
                      </button>
                    )}
                    {module.slug === 'cheques' && row.data.email && !['Deposited', 'Paid By Bank Transfer', 'Paid By Cash', 'Returned'].includes(row.status) && isReminderDue(row.data.chequeDate, 5) && (
                      <button
                        onClick={() => setConfirmReminder({ url: `/api/cheques/${row.id}/deposit-reminder`, key: `${row.id}-reminder`, title: 'Send Deposit Reminder', description: `Send the 5-day deposit reminder email for this cheque (${row.title})?` })}
                        disabled={sendingEmail[`${row.id}-reminder`]}
                        title={row.data.depositReminderEmailSentAt ? 'Resend Deposit Reminder' : 'Send Deposit Reminder'}
                        className="mr-1 rounded-lg p-2 text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {sendingEmail[`${row.id}-reminder`] ? <Spinner size="sm" color="muted" /> : <AlertTriangle className="h-4 w-4" />}
                      </button>
                    )}
                    {module.slug === 'cheques' && (
                      <span className="mr-2 inline-flex max-w-[220px] flex-col items-end whitespace-normal">
                        <span className="flex flex-wrap justify-end gap-1.5">
                          {row.data.deferralStatus === 'Requested' && !row.data.deferralInvoiceId && (
                            <button
                              onClick={() => convertChequeToInvoice(row)}
                              disabled={chequeActionLoading[row.id]}
                              title="Create Deferral Fee Invoice"
                              className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <FileText className="inline h-3.5 w-3.5 mr-1" />
                              {chequeActionLoading[row.id] ? 'Creating…' : 'Create Invoice'}
                            </button>
                          )}
                          {row.data.deferralInvoiceId && (
                            <button
                              onClick={() => sendInvoiceEmailFor(row.data.deferralInvoiceId, row.id)}
                              disabled={sendingEmail[row.id]}
                              title="Resend Deferral Fee Invoice"
                              className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Send className="inline h-3.5 w-3.5 mr-1" />
                              {sendingEmail[row.id] ? 'Sending…' : 'Resend Invoice'}
                            </button>
                          )}
                          {row.data.deferralInvoiceId && row.data.deferralStatus === 'Requested' && (
                            <>
                              <button
                                onClick={() => setChequeDeferralDecision(row, 'Approved')}
                                disabled={chequeActionLoading[row.id]}
                                title="Approve Deferral Request (payment received)"
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-green-600 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Check className="inline h-3.5 w-3.5 mr-1" />Approve
                              </button>
                              <button
                                onClick={() => { if (confirm('Reject this cheque deferral/hold request?')) setChequeDeferralDecision(row, 'Rejected'); }}
                                disabled={chequeActionLoading[row.id]}
                                title="Reject Deferral Request"
                                className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <XIcon className="inline h-3.5 w-3.5 mr-1" />Reject
                              </button>
                            </>
                          )}
                        </span>
                        {chequeActionError[row.id] && <span className="mt-0.5 text-[11px] font-medium text-red-600">{chequeActionError[row.id]}</span>}
                      </span>
                    )}
                    {module.slug === 'quotations' && row.status === 'Accepted' && (
                      row.data.invoiceId ? (
                        <span className="mr-2 inline-flex flex-col items-end">
                          <button
                            onClick={() => sendInvoiceEmailFor(row.data.invoiceId, row.id)}
                            disabled={sendingEmail[row.id]}
                            title="Resend Invoice Email"
                            className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <FileText className="inline h-3.5 w-3.5 mr-1" />
                            {sendingEmail[row.id] ? 'Sending…' : 'Resend Invoice'}
                          </button>
                        </span>
                      ) : !row.data.email ? (
                        <span className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-400" title="This quotation has no email on file">No Email</span>
                      ) : (
                        <button
                          onClick={() => setInvoiceFromQuoteRow(row)}
                          title="Create Invoice"
                          className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                        >
                          <FileText className="inline h-3.5 w-3.5 mr-1" />
                          Create Invoice
                        </button>
                      )
                    )}
                    {(module.slug === 'clients' || module.slug === 'leads') && row.data.telephone && (
                      <a
                        href={`https://wa.me/${String(row.data.telephone).replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Chat on WhatsApp"
                        className="mr-2 inline-flex rounded-lg p-2 text-green-600 hover:bg-green-50"
                      >
                        <WhatsAppIcon className="h-4 w-4" />
                      </a>
                    )}
                    <button onClick={() => startEdit(row)} className="mr-2 rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Eye className="h-4 w-4" /></button>
                    <button onClick={() => remove(row.id)} className="rounded-lg p-2 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && <tr><td className="px-5 py-8 text-slate-500" colSpan={module.tableFields.length + 2}>No records found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Transfer to Quotation confirmation modal */}
      {confirmTransferRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { if (!transferring[confirmTransferRow.id]) setConfirmTransferRow(null); }} />
          <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50">
              <Send className="h-5 w-5 text-blue-600" />
            </div>
            <h2 className="mt-3 text-lg font-bold">Transfer to Quotation</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              A draft quotation will be created for <span className="font-semibold text-slate-700">{confirmTransferRow.title}</span> with this lead's details pre-filled. The lead status will be updated to <span className="font-semibold text-slate-700">Transferred to Quotation</span>.
            </p>
            {transferError && (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{transferError}</p>
            )}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmTransferRow(null)}
                disabled={transferring[confirmTransferRow.id]}
                className="btn-secondary w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={doTransfer}
                disabled={transferring[confirmTransferRow.id]}
                className="btn-primary flex w-full items-center justify-center gap-2 sm:w-auto sm:min-w-[140px]"
              >
                {transferring[confirmTransferRow.id]
                  ? <><Spinner size="sm" color="white" /><span>Transferring…</span></>
                  : <><Send className="h-4 w-4" /><span>Transfer to Quote</span></>
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reminder email confirmation modal (contract renewal/expiry, cheque deposit notice/reminder) */}
      {confirmReminder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { if (!sendingEmail[confirmReminder.key]) setConfirmReminder(null); }} />
          <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50">
              <Send className="h-5 w-5 text-blue-600" />
            </div>
            <h2 className="mt-3 text-lg font-bold">{confirmReminder.title}</h2>
            <p className="mt-1.5 text-sm text-slate-500">{confirmReminder.description}</p>
            {emailSendError[confirmReminder.key] && (
              <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{emailSendError[confirmReminder.key]}</p>
            )}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmReminder(null)}
                disabled={sendingEmail[confirmReminder.key]}
                className="btn-secondary w-full sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={sendConfirmedReminder}
                disabled={sendingEmail[confirmReminder.key]}
                className="btn-primary flex w-full items-center justify-center gap-2 sm:w-auto sm:min-w-[140px]"
              >
                {sendingEmail[confirmReminder.key]
                  ? <><Spinner size="sm" color="white" /><span>Sending…</span></>
                  : <><Send className="h-4 w-4" /><span>Send Email</span></>
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {invoiceFromBookingRow && (
        <InvoiceForm
          existing={null}
          fromBooking={invoiceFromBookingRow}
          modal
          onClose={() => setInvoiceFromBookingRow(null)}
          onSaved={load}
        />
      )}

      {invoiceFromQuoteRow && (
        <InvoiceForm
          existing={null}
          fromQuote={invoiceFromQuoteRow}
          modal
          onClose={() => setInvoiceFromQuoteRow(null)}
          onSaved={load}
        />
      )}

      {quoteFromLeadRow && (
        <QuotationForm
          existing={null}
          fromLead={quoteFromLeadRow}
          modal
          onClose={() => setQuoteFromLeadRow(null)}
          onSaved={load}
        />
      )}

      {showImport && <ImportModal module={module} onClose={() => setShowImport(false)} onSaved={load} />}

      {recordPaymentRow && (
        <RecordPaymentModal
          invoice={recordPaymentRow}
          onClose={() => setRecordPaymentRow(null)}
          onSaved={load}
        />
      )}

      {lightbox && <ImageLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
    </div>
  );
}

function SystemModule({ module }: { module: ModuleConfig; }) {
  const cards = {
    'floor-plan': ['Available units', 'Occupied units', 'Reserved units', 'Expiring soon', 'Under maintenance', 'Vacant by location'],
    'payment-alerts': ['Due today', 'Overdue 1–30 days', 'Overdue 31–60 days', 'Overdue 60+ days', 'Stripe failed', 'Deposit refunds due'],
    dashboard: []
  } as Record<string, string[]>;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-[rgb(var(--accent))]">{module.group}</p>
        <h1 className="mt-1 text-2xl font-black sm:text-3xl">{module.title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-500">{module.description}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(cards[module.slug] || ['Configuration', 'Reports', 'Actions']).map((item, index) => (
          <div key={item} className="card p-5">
            <p className="text-sm text-slate-500">{item}</p>
            <p className="mt-3 text-3xl font-black">{index + 1}</p>
            <p className="mt-2 text-xs text-slate-500">This panel is ready to connect to live CRM data.</p>
          </div>
        ))}
      </div>
    </div>
  );
}
