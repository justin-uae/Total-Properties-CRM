'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, X } from 'lucide-react';
import { COMMISSION_KINDS, PM_COMMISSIONS, PM_DIRECTORY, PM_PROPERTIES, PROPERTY_TYPES } from '@/lib/property-management';
import { CommissionLibrary, rateLabel } from './Commissions';
import { downloadCsv, ExportButton } from './export';
import { FilterSelect } from './FilterSelect';
import { matchesScope, PmPerms, PmRecord } from './shared';

type Filters = { q: string; company: string; area: string; type: string; kind: string };
const EMPTY: Filters = { q: '', company: '', area: '', type: '', kind: '' };

async function load(module: string): Promise<PmRecord[]> {
  const res = await fetch(`/api/records?module=${module}`, { cache: 'no-store' });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Could not load commission details');
  return json.records || [];
}

/** Commission rates and referral fees across every management company. */
export function CommissionsPage({ perms, canExport }: { perms: PmPerms; canExport: boolean }) {
  const [records, setRecords] = useState<PmRecord[]>([]);
  const [companies, setCompanies] = useState<PmRecord[]>([]);
  const [units, setUnits] = useState<PmRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [r, c, u] = await Promise.all([load(PM_COMMISSIONS), load(PM_DIRECTORY), load(PM_PROPERTIES)]);
      setRecords(r);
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
  const areas = useMemo(() => Array.from(new Set([...units, ...records].map((r) => String(r.data.area || '').trim()).filter(Boolean))).sort(), [units, records]);
  const types = useMemo(() => PROPERTY_TYPES.filter((t) => [...units, ...records].some((r) => r.data.propertyType === t)), [units, records]);

  const q = filters.q.trim().toLowerCase();
  const shown = records.filter((r) => {
    const d = r.data;
    if (filters.company && d.companyId !== filters.company) return false;
    if (filters.kind && d.kind !== filters.kind) return false;
    if (!matchesScope(r, units, filters.area, filters.type)) return false;
    return !q || [r.title, d.kind, rateLabel(d), d.area, d.propertyType, d.paidBy, d.paymentDue, d.paymentTerms, d.notes, companyMap.get(d.companyId)?.title, ...(Array.isArray(d.files) ? d.files.map((f: any) => f.name) : [])]
      .some((v) => String(v || '').toLowerCase().includes(q));
  });

  const hasFilters = Object.values(filters).some(Boolean);
  const set = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }));

  function exportCsv() {
    downloadCsv('commission-structure', ['Management Company', 'Kind', 'Title', 'Rate', 'Minimum (AED)', 'VAT', 'Paid By', 'Location', 'Property Type', 'When It Is Paid', 'Payment Terms', 'Agreement Start', 'Agreement End', 'Agreements', 'Status', 'Notes', 'Last Updated', 'Updated By'],
      shown.map((r) => {
        const d = r.data;
        return [companyMap.get(d.companyId)?.title || d.companyName, d.kind, r.title, rateLabel(d), d.minimum, d.vat, d.paidBy, d.area, d.propertyType, d.paymentDue, d.paymentTerms, d.startDate, d.expiryDate,
          (Array.isArray(d.files) ? d.files : []).map((f: any) => f.name).join('; '), r.status, d.notes, new Date(r.data.updatedAtIso || r.updatedAt).toLocaleDateString('en-GB'), r.data.updatedByName];
      }));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[rgb(var(--accent))]">Property Management</p>
          <h1 className="mt-1.5 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Commission Structure</h1>
          <p className="mt-1.5 text-sm text-slate-500">Commission rates, referral fees, agreements and payment terms by company.</p>
        </div>
        <div className="flex shrink-0 gap-2">
        <button onClick={refresh} disabled={loading} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-700" title="Refresh" aria-label="Refresh">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
        {canExport && <ExportButton onClick={exportCsv} disabled={!shown.length} />}
        </div>
      </div>

      <div className="flex flex-col gap-2 xl:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={filters.q} onChange={(e) => set('q', e.target.value)} className="input h-10 !pl-10" placeholder="Search company, title, terms or agreement..." />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex">
          <FilterSelect label="All companies" value={filters.company} onChange={(v) => set('company', v)} options={companies.map((c) => [c.id, c.title])} className="xl:w-52" />
          <FilterSelect label="All locations" value={filters.area} onChange={(v) => set('area', v)} options={areas.map((a) => [a, a])} className="xl:w-40" />
          <FilterSelect label="All types" value={filters.type} onChange={(v) => set('type', v)} options={types.map((t) => [t, t])} className="xl:w-40" />
          <FilterSelect label="Rates and fees" value={filters.kind} onChange={(v) => set('kind', v)} options={COMMISSION_KINDS.map((k) => [k, k])} className="xl:w-40" />
        </div>
        {hasFilters && (
          <button onClick={() => setFilters(EMPTY)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-500 hover:bg-white hover:text-slate-800"><X className="h-4 w-4" />Clear</button>
        )}
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <CommissionLibrary records={shown} setRecords={setRecords} loading={loading && !records.length} companies={companies} areas={areas} perms={perms} filtered={hasFilters} defaultCompanyId={filters.company} />
    </div>
  );
}
