'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Hourglass, KeyRound, Network, Plus, RefreshCw, Search, X } from 'lucide-react';
import { PM_DIRECTORY, PM_PROPERTIES, PROPERTY_TYPES, UNIT_STATUSES } from '@/lib/property-management';
import { Spinner } from '@/components/ui/Spinner';
import { AvailabilityLists } from './AvailabilityLists';
import { downloadCsv, ExportButton } from './export';
import { FilterSelect } from './FilterSelect';
import { PropertyTree } from './PropertyTree';
import { PANEL, PmPerms, PmRecord } from './shared';
import { OPEN_STATUSES, PmUnit } from './unit-shared';
import { useUnitEditor } from './useUnitEditor';

type Filters = { q: string; company: string; area: string; type: string; status: string };
const EMPTY: Filters = { q: '', company: '', area: '', type: '', status: '' };
/** Quick filters on the summary bar; '' = all. "open" = Available + Special Rate. */
const QUICK = { open: OPEN_STATUSES, offer: ['Under Offer', 'Reserved', 'Booked'], let: ['Rented', 'Not Available'] } as const;

export function PropertyAvailability({ perms, canExport }: { perms: PmPerms; canExport: boolean }) {
  const [units, setUnits] = useState<PmUnit[]>([]);
  const [companies, setCompanies] = useState<PmRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [quick, setQuick] = useState<'' | keyof typeof QUICK>('');
  const editor = useUnitEditor({ companies, units, setUnits });

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [u, c] = await Promise.all([
        fetch(`/api/records?module=${PM_PROPERTIES}`, { cache: 'no-store' }).then((r) => r.json().then((j) => (r.ok ? j : Promise.reject(new Error(j.message || 'Could not load units'))))),
        fetch(`/api/records?module=${PM_DIRECTORY}`, { cache: 'no-store' }).then((r) => r.json().then((j) => (r.ok ? j : Promise.reject(new Error(j.message || 'Could not load companies')))))
      ]);
      setUnits(u.records || []);
      setCompanies((c.records || []).sort((a: PmRecord, b: PmRecord) => a.title.localeCompare(b.title)));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const companyMap = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);
  const areas = useMemo(() => Array.from(new Set(units.map((u) => String(u.data.area || '').trim()).filter(Boolean))).sort(), [units]);
  const types = useMemo(() => Array.from(new Set([...PROPERTY_TYPES.filter((t) => units.some((u) => u.data.propertyType === t)), ...units.map((u) => u.data.propertyType).filter(Boolean)])), [units]);

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return units.filter((u) => {
      const d = u.data;
      if (filters.company && d.companyId !== filters.company) return false;
      if (filters.area && String(d.area || '').trim() !== filters.area) return false;
      if (filters.type && d.propertyType !== filters.type) return false;
      if (filters.status && u.status !== filters.status) return false;
      if (quick && !(QUICK[quick] as readonly string[]).includes(u.status)) return false;
      if (q && ![d.unitNo, d.building, d.project, d.area, d.description, d.facilities, d.charges, d.propertyType, companyMap.get(d.companyId)?.title].some((v) => String(v || '').toLowerCase().includes(q))) return false;
      return true;
    });
  }, [units, filters, quick, companyMap]);

  const counts = useMemo(() => ({
    all: units.length,
    open: units.filter((u) => QUICK.open.includes(u.status as any)).length,
    offer: units.filter((u) => (QUICK.offer as readonly string[]).includes(u.status)).length,
    let: units.filter((u) => (QUICK.let as readonly string[]).includes(u.status)).length
  }), [units]);

  const hasFilters = quick !== '' || Object.values(filters).some(Boolean);
  const set = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }));

  function exportCsv() {
    const head = ['Management Company', 'Project', 'Area', 'Building', 'Unit No.', 'Property Type', 'Description', 'Rent (AED)', 'SQM', 'Parking', 'Security Deposit', 'Charges / Additional Information', 'Facilities', 'Status', 'Status Note', 'Last Updated', 'Updated By'];
    const rows = filtered.map((u) => {
      const d = u.data;
      return [companyMap.get(d.companyId)?.title || d.companyName, d.project, d.area, d.building, d.unitNo, d.propertyType, d.description, d.rent, d.sqm, d.parking, d.securityDeposit, d.charges, d.facilities, u.status, d.statusNote,
        new Date(d.updatedAtIso || u.updatedAt).toLocaleDateString('en-GB'), d.updatedByName];
    });
    downloadCsv('property-availability', head, rows);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[rgb(var(--accent))]">Property Management</p>
          <h1 className="mt-1.5 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Property Availability</h1>
          <p className="mt-1.5 text-sm text-slate-500">Units offered by management companies — company, project, building and unit.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-700" title="Refresh" aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {canExport && <ExportButton onClick={exportCsv} disabled={!filtered.length} />}
          {perms.create && (
            <button onClick={() => editor.actions.onAdd(filters.company ? { companyId: filters.company } : {})} disabled={!companies.length} className="btn-primary inline-flex h-10 items-center gap-2 disabled:opacity-50">
              <Plus className="h-4 w-4" />Add Unit
            </button>
          )}
        </div>
      </div>

      <div className={`${PANEL} grid grid-cols-2 divide-slate-100 lg:grid-cols-4 lg:divide-x`}>
        <Quick icon={Network} label="All units" value={counts.all} tone="bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]" bar="bg-[rgb(var(--accent))]" active={quick === ''} onClick={() => setQuick('')} />
        <Quick icon={CheckCircle2} label="Available" value={counts.open} tone="bg-emerald-50 text-emerald-600" bar="bg-emerald-500" active={quick === 'open'} onClick={() => setQuick(quick === 'open' ? '' : 'open')} />
        <Quick icon={Hourglass} label="Offer / reserved / booked" value={counts.offer} tone="bg-amber-50 text-amber-600" bar="bg-amber-500" active={quick === 'offer'} onClick={() => setQuick(quick === 'offer' ? '' : 'offer')} />
        <Quick icon={KeyRound} label="Rented / not available" value={counts.let} tone="bg-slate-100 text-slate-500" bar="bg-slate-400" active={quick === 'let'} onClick={() => setQuick(quick === 'let' ? '' : 'let')} />
      </div>

      <div className="flex flex-col gap-2 xl:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={filters.q} onChange={(e) => set('q', e.target.value)} className="input h-10 !pl-10" placeholder="Search unit no., building, project, description or facilities..." />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex">
          <FilterSelect label="All companies" value={filters.company} onChange={(v) => set('company', v)} options={companies.map((c) => [c.id, c.title])} className="xl:w-52" />
          <FilterSelect label="All locations" value={filters.area} onChange={(v) => set('area', v)} options={areas.map((a) => [a, a])} className="xl:w-40" />
          <FilterSelect label="All types" value={filters.type} onChange={(v) => set('type', v)} options={types.map((t) => [t, t])} className="xl:w-40" />
          <FilterSelect label="All statuses" value={filters.status} onChange={(v) => set('status', v)} options={UNIT_STATUSES.map((s) => [s, s])} className="xl:w-40" />
        </div>
        {hasFilters && (
          <button onClick={() => { setFilters(EMPTY); setQuick(''); }} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-500 hover:bg-white hover:text-slate-800">
            <X className="h-4 w-4" />Clear
          </button>
        )}
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <div className="space-y-6">
        <div className="min-w-0">
          {loading && !units.length ? (
            <div className="flex justify-center py-20"><Spinner size="lg" /></div>
          ) : filtered.length ? (
            <>
              {hasFilters && <p className="mb-1 text-sm text-slate-500">Showing <span className="font-semibold text-slate-700">{filtered.length}</span> of {units.length} units</p>}
              <PropertyTree units={filtered} companies={companyMap} perms={perms} actions={editor.actions} />
            </>
          ) : (
            <div className={`${PANEL} flex flex-col items-center px-6 py-16 text-center`}>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]"><Network className="h-7 w-7" /></div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">{units.length ? 'No units match your filters' : 'No units yet'}</h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                {units.length ? 'Try a different search, or clear the filters.'
                  : companies.length ? 'Add the units from a management company’s availability list to build the tree.'
                  : 'Add a management company first, then add its available units here.'}
              </p>
              {!units.length && (companies.length
                ? perms.create && <button onClick={() => editor.actions.onAdd({})} className="btn-primary mt-5 inline-flex items-center gap-2"><Plus className="h-4 w-4" />Add Unit</button>
                : <Link href={`/modules/${PM_DIRECTORY}`} className="btn-primary mt-5 inline-flex items-center gap-2">Go to Management Directory</Link>)}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <AvailabilityLists companies={companies} perms={perms} limit={8} />
        </div>
      </div>

      {editor.element}
    </div>
  );
}

function Quick({ icon: Icon, label, value, tone, bar, active, onClick }: { icon: any; label: string; value: number; tone: string; bar: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={`relative flex items-center gap-3.5 px-5 py-4 text-left transition ${active ? 'bg-slate-50/80' : 'hover:bg-slate-50/60'}`}>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0">
        <span className="block text-xl font-black leading-none text-slate-900">{value}</span>
        <span className="mt-1 block truncate text-xs font-medium text-slate-500">{label}</span>
      </span>
      {active && <span className={`absolute inset-x-5 bottom-0 h-0.5 rounded-full ${bar}`} />}
    </button>
  );
}
