'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ClipboardList, ExternalLink, FolderOpen, RefreshCw, Search, X } from 'lucide-react';
import { PM_DIRECTORY, PM_DOCUMENTS, PM_PROPERTIES, PM_REQUIREMENTS, PROPERTY_TYPES } from '@/lib/property-management';
import { Spinner } from '@/components/ui/Spinner';
import { DocumentLibrary } from './Documents';
import { downloadCsv, ExportButton } from './export';
import { FilterSelect } from './FilterSelect';
import { chequesLabel, RequirementsForm, RequirementsPanel } from './Requirements';
import { CompanyAvatar, companyOffers, matchesScope, PANEL, PmPerms, PmRecord } from './shared';

type Filters = { q: string; company: string; area: string; type: string };
const EMPTY: Filters = { q: '', company: '', area: '', type: '' };

async function load(module: string): Promise<PmRecord[]> {
  const res = await fetch(`/api/records?module=${module}`, { cache: 'no-store' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Could not load documents');
  return json.records || [];
}

/** Documents and leasing requirements across every management company. */
export function DocumentsPage({ perms, canExport }: { perms: PmPerms; canExport: boolean }) {
  const [docs, setDocs] = useState<PmRecord[]>([]);
  const [requirements, setRequirements] = useState<PmRecord[]>([]);
  const [companies, setCompanies] = useState<PmRecord[]>([]);
  const [units, setUnits] = useState<PmRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<'documents' | 'requirements'>('documents');
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<PmRecord | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [d, r, c, u] = await Promise.all([load(PM_DOCUMENTS), load(PM_REQUIREMENTS), load(PM_DIRECTORY), load(PM_PROPERTIES)]);
      setDocs(d);
      setRequirements(r);
      setCompanies(c.sort((a, b) => a.title.localeCompare(b.title)));
      setUnits(u);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const companyMap = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);
  const reqMap = useMemo(() => new Map(requirements.map((r) => [r.data.companyId, r])), [requirements]);
  const areas = useMemo(() => Array.from(new Set([...units, ...docs].map((r) => String(r.data.area || '').trim()).filter(Boolean))).sort(), [units, docs]);
  const types = useMemo(() => PROPERTY_TYPES.filter((t) => [...units, ...docs].some((r) => r.data.propertyType === t)), [units, docs]);

  const q = filters.q.trim().toLowerCase();
  const has = (values: unknown[]) => !q || values.some((v) => String(v || '').toLowerCase().includes(q));

  const shownDocs = docs.filter((doc) => {
    const d = doc.data;
    if (filters.company && d.companyId !== filters.company) return false;
    if (!matchesScope(doc, units, filters.area, filters.type)) return false;
    return has([doc.title, d.category, d.area, d.propertyType, d.notes, companyMap.get(d.companyId)?.title, ...(Array.isArray(d.files) ? d.files.map((f: any) => f.name) : [])]);
  });

  const shownCompanies = companies.filter((c) => {
    if (filters.company && c.id !== filters.company) return false;
    if (!companyOffers(units, c.id, filters.area, filters.type)) return false;
    const r = reqMap.get(c.id)?.data || {};
    return has([c.title, r.securityDeposit, r.agencyFee, r.otherFees, r.paymentTerms, r.leasingConditions, ...(r.docsIndividual || []), ...(r.docsCompany || [])]);
  });

  const hasFilters = Object.values(filters).some(Boolean);
  const set = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }));

  function exportCsv() {
    if (view === 'documents') {
      downloadCsv('documents', ['Management Company', 'Category', 'Title', 'Location', 'Property Type', 'Expiry Date', 'Files', 'Notes', 'Last Updated', 'Updated By'],
        shownDocs.map((r) => [companyMap.get(r.data.companyId)?.title || r.data.companyName, r.data.category, r.title, r.data.area, r.data.propertyType, r.data.expiryDate,
          (Array.isArray(r.data.files) ? r.data.files : []).map((f: any) => f.name).join('; '), r.data.notes, new Date(r.data.updatedAtIso || r.updatedAt).toLocaleDateString('en-GB'), r.data.updatedByName]));
    } else {
      downloadCsv('leasing-requirements', ['Management Company', 'Security Deposit', 'Agency Fee', 'Other Fees', 'Cheques', 'Minimum Term', 'Notice Period', 'Payment Terms', 'Leasing Conditions', 'Documents (Individual)', 'Documents (Company)', 'Last Updated', 'Updated By'],
        shownCompanies.map((c) => {
          const r = reqMap.get(c.id);
          if (!r) return [c.title];
          const d = r.data;
          return [c.title, d.securityDeposit, d.agencyFee, d.otherFees, chequesLabel(d.cheques), d.minimumTerm, d.noticePeriod, d.paymentTerms, d.leasingConditions, (d.docsIndividual || []).join('; '), (d.docsCompany || []).join('; '), new Date(r.data.updatedAtIso || r.updatedAt).toLocaleDateString('en-GB'), r.data.updatedByName];
        }));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[rgb(var(--accent))]">Property Management</p>
          <h1 className="mt-1.5 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Documents & Requirements</h1>
          <p className="mt-1.5 text-sm text-slate-500">Company paperwork, and what each company asks for when leasing.</p>
        </div>
        <div className="flex shrink-0 gap-2">
        <button onClick={refresh} disabled={loading} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-700" title="Refresh" aria-label="Refresh">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
        {canExport && <ExportButton onClick={exportCsv} disabled={view === 'documents' ? !shownDocs.length : !shownCompanies.length} />}
        </div>
      </div>

      <div className="inline-flex max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
        {([['documents', 'Documents', FolderOpen, docs.length], ['requirements', 'Leasing requirements', ClipboardList, requirements.length]] as const).map(([id, label, Icon, count]) => (
          <button key={id} onClick={() => setView(id)} aria-pressed={view === id}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${view === id ? 'bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]' : 'text-slate-500 hover:text-slate-800'}`}>
            <Icon className="h-4 w-4" />{label}<span className="text-xs opacity-60">{count}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 xl:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={filters.q} onChange={(e) => set('q', e.target.value)} className="input h-10 !pl-10" placeholder={view === 'documents' ? 'Search title, file name, company or notes...' : 'Search company, fees, terms or required documents...'} />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:flex">
          <FilterSelect label="All companies" value={filters.company} onChange={(v) => set('company', v)} options={companies.map((c) => [c.id, c.title])} className="xl:w-56" />
          <FilterSelect label="All locations" value={filters.area} onChange={(v) => set('area', v)} options={areas.map((a) => [a, a])} className="xl:w-44" />
          <FilterSelect label="All types" value={filters.type} onChange={(v) => set('type', v)} options={types.map((t) => [t, t])} className="xl:w-44" />
        </div>
        {hasFilters && (
          <button onClick={() => setFilters(EMPTY)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-500 hover:bg-white hover:text-slate-800"><X className="h-4 w-4" />Clear</button>
        )}
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {view === 'documents' ? (
        <DocumentLibrary docs={shownDocs} setDocs={setDocs} loading={loading && !docs.length} companies={companies} areas={areas} perms={perms} filtered={hasFilters} defaultCompanyId={filters.company} />
      ) : loading && !companies.length ? (
        <div className="flex justify-center py-12"><Spinner /></div>
      ) : shownCompanies.length ? (
        <div className="space-y-3">
          {shownCompanies.map((c) => {
            const r = reqMap.get(c.id);
            const isOpen = open === c.id;
            return (
              <section key={c.id} className={`${PANEL} overflow-hidden`}>
                <button onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen} className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 text-left transition hover:bg-slate-50/60 lg:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <CompanyAvatar name={c.title} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-slate-900">{c.title}</span>
                    <span className="block truncate text-xs text-slate-500">{r ? `${(r.data.docsIndividual || []).length + (r.data.docsCompany || []).length} required documents` : 'Requirements not added yet'}</span>
                  </span>
                  <Cell label="Security deposit" value={r?.data.securityDeposit} />
                  <Cell label="Agency fee" value={r?.data.agencyFee} />
                  <Cell label="Cheques" value={chequesLabel(r?.data.cheques)} />
                  <ChevronDown className={`h-5 w-5 text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100">
                    <RequirementsPanel bare company={c} record={r} perms={perms} onEdit={() => setEditing(c)} />
                    <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-2.5">
                      <Link href={`/modules/${PM_DIRECTORY}/${c.id}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--accent))] hover:underline">Open company profile<ExternalLink className="h-3 w-3" /></Link>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className={`${PANEL} px-6 py-12 text-center text-sm text-slate-500`}>{companies.length ? 'No companies match your filters.' : 'Add a management company first.'}</div>
      )}

      {editing && (
        <RequirementsForm company={editing} record={reqMap.get(editing.id)} onClose={() => setEditing(null)}
          onSaved={(record) => { setEditing(null); setRequirements((prev) => [record, ...prev.filter((r) => r.id !== record.id)]); }} />
      )}
    </div>
  );
}

function Cell({ label, value }: { label: string; value?: string }) {
  return (
    <span className="hidden min-w-0 lg:block">
      <span className="block text-xs text-slate-400">{label}</span>
      <span className={`block truncate text-sm ${value ? 'font-semibold text-slate-700' : 'text-slate-300'}`} title={value}>{value || '—'}</span>
    </span>
  );
}
