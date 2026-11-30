'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, BadgeCheck, Ban, Building2, Mail, MapPin, Phone, Plus, RefreshCw, Search, UserRound, X } from 'lucide-react';
import { ADVERTISING_ALLOWED, ADVERTISING_NOT_ALLOWED, PM_DIRECTORY, PM_PROPERTIES, PROPERTY_TYPES } from '@/lib/property-management';
import { Spinner } from '@/components/ui/Spinner';
import { CompanyForm } from './CompanyForm';
import { downloadCsv, ExportButton } from './export';
import { FilterSelect } from './FilterSelect';
import { AdvertisingBadge, CompanyAvatar, companyOffers, PANEL, PmPerms, PmRecord, UpdatedStamp } from './shared';

type AdFilter = 'all' | 'allowed' | 'not-allowed';
type SortKey = 'name' | 'updated';

export function ManagementDirectory({ perms, canExport }: { perms: PmPerms; canExport: boolean }) {
  const [rows, setRows] = useState<PmRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [adFilter, setAdFilter] = useState<AdFilter>('all');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [area, setArea] = useState('');
  const [type, setType] = useState('');
  const [units, setUnits] = useState<PmRecord[]>([]);
  const [sort, setSort] = useState<SortKey>('name');
  const [showForm, setShowForm] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/records?module=${PM_DIRECTORY}`, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Could not load the directory');
      setRows(json.records || []);
      // Only used by the location / type filters, so the directory still works without them.
      fetch(`/api/records?module=${PM_PROPERTIES}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { records: [] }))
        .then((j) => setUnits(j.records || []))
        .catch(() => undefined);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const areas = useMemo(() => Array.from(new Set(units.map((u) => String(u.data.area || '').trim()).filter(Boolean))).sort(), [units]);
  const types = useMemo(() => PROPERTY_TYPES.filter((t) => units.some((u) => u.data.propertyType === t)), [units]);
  const inStatus = useMemo(() => rows.filter((r) => statusFilter === 'all' || r.status === statusFilter), [rows, statusFilter]);
  const counts = useMemo(() => ({
    total: inStatus.length,
    allowed: inStatus.filter((r) => r.data.advertisingPermission === ADVERTISING_ALLOWED).length,
    notAllowed: inStatus.filter((r) => r.data.advertisingPermission === ADVERTISING_NOT_ALLOWED).length
  }), [inStatus]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inStatus
      .filter((r) => companyOffers(units, r.id, area, type))
      .filter((r) => adFilter === 'all' || r.data.advertisingPermission === (adFilter === 'allowed' ? ADVERTISING_ALLOWED : ADVERTISING_NOT_ALLOWED))
      .filter((r) => !q || [r.title, r.data.contactPerson, r.data.telephone, r.data.email, r.data.officeAddress].some((v) => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => sort === 'name'
        ? a.title.localeCompare(b.title)
        : new Date(b.data.updatedAtIso || b.updatedAt).getTime() - new Date(a.data.updatedAtIso || a.updatedAt).getTime());
  }, [inStatus, units, query, adFilter, area, type, sort]);

  const hasFilters = Boolean(query || area || type || adFilter !== 'all' || statusFilter !== 'Active');
  function clear() {
    setQuery('');
    setArea('');
    setType('');
    setAdFilter('all');
    setStatusFilter('Active');
  }

  function exportCsv() {
    downloadCsv('management-directory', ['Company', 'Contact Person', 'Position', 'Contact Number', 'Email', 'Website', 'Office Address', 'Advertising Permission', 'Status', 'Notes', 'Last Updated', 'Updated By'],
      visible.map((r) => [r.title, r.data.contactPerson, r.data.contactRole, r.data.telephone, r.data.email, r.data.website, r.data.officeAddress, r.data.advertisingPermission, r.status, r.data.notes,
        new Date(r.data.updatedAtIso || r.updatedAt).toLocaleDateString('en-GB'), r.data.updatedByName]));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[rgb(var(--accent))]">Property Management</p>
          <h1 className="mt-1.5 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Management Directory</h1>
          <p className="mt-1.5 text-sm text-slate-500">Property management companies we work with. Open one to see its full profile.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-700" title="Refresh" aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {canExport && <ExportButton onClick={exportCsv} disabled={!visible.length} />}
          {perms.create && <button onClick={() => setShowForm(true)} className="btn-primary inline-flex h-10 items-center gap-2"><Plus className="h-4 w-4" />Add Company</button>}
        </div>
      </div>

      {/* Summary + advertising filter in one bar */}
      <div className={`${PANEL} grid divide-y divide-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0`}>
        <Segment icon={Building2} label="All companies" value={counts.total} tone="accent" active={adFilter === 'all'} onClick={() => setAdFilter('all')} />
        <Segment icon={BadgeCheck} label="Allowed to advertise" value={counts.allowed} tone="emerald" active={adFilter === 'allowed'} onClick={() => setAdFilter('allowed')} />
        <Segment icon={Ban} label="Not allowed to advertise" value={counts.notAllowed} tone="rose" active={adFilter === 'not-allowed'} onClick={() => setAdFilter('not-allowed')} />
      </div>

      <div className="flex flex-col gap-2 xl:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} className="input h-10 !pl-10" placeholder="Search company, contact, phone, email or address..." />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex">
          <FilterSelect label="All locations" value={area} onChange={setArea} options={areas.map((a) => [a, a])} className="xl:w-40" />
          <FilterSelect label="All types" value={type} onChange={setType} options={types.map((t) => [t, t])} className="xl:w-36" />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input h-10 xl:w-36" aria-label="Status">
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="all">All statuses</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="input h-10 xl:w-44" aria-label="Sort">
            <option value="name">Name A–Z</option>
            <option value="updated">Recently updated</option>
          </select>
        </div>
        {hasFilters && (
          <button onClick={clear} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-500 hover:bg-white hover:text-slate-800"><X className="h-4 w-4" />Clear</button>
        )}
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {loading && !rows.length ? (
        <div className="flex justify-center py-20"><Spinner size="lg" /></div>
      ) : visible.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((r) => <CompanyCard key={r.id} record={r} />)}
        </div>
      ) : (
        <div className={`${PANEL} flex flex-col items-center px-6 py-16 text-center`}>
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]"><Building2 className="h-7 w-7" /></div>
          <h3 className="mt-4 text-lg font-bold text-slate-900">{rows.length ? 'No companies match your filters' : 'No management companies yet'}</h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500">{rows.length ? 'Try a different search, or clear the filters.' : 'Add the first property management company to start building the directory.'}</p>
          {!rows.length && perms.create && <button onClick={() => setShowForm(true)} className="btn-primary mt-5 inline-flex items-center gap-2"><Plus className="h-4 w-4" />Add Company</button>}
        </div>
      )}

      {showForm && (
        <CompanyForm
          onClose={() => setShowForm(false)}
          onSaved={(record) => { setShowForm(false); setRows((prev) => [record, ...prev]); }}
        />
      )}
    </div>
  );
}

const SEGMENT_TONES = {
  accent: { icon: 'bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]', bar: 'bg-[rgb(var(--accent))]' },
  emerald: { icon: 'bg-emerald-50 text-emerald-600', bar: 'bg-emerald-500' },
  rose: { icon: 'bg-rose-50 text-rose-600', bar: 'bg-rose-500' }
};

function Segment({ icon: Icon, label, value, tone, active, onClick }: { icon: any; label: string; value: number; tone: keyof typeof SEGMENT_TONES; active: boolean; onClick: () => void }) {
  const t = SEGMENT_TONES[tone];
  return (
    <button onClick={onClick} aria-pressed={active} className={`relative flex items-center gap-3.5 px-5 py-4 text-left transition first:rounded-t-2xl last:rounded-b-2xl sm:first:rounded-l-2xl sm:first:rounded-tr-none sm:last:rounded-r-2xl sm:last:rounded-bl-none ${active ? 'bg-slate-50/80' : 'hover:bg-slate-50/60'}`}>
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${t.icon}`}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0">
        <span className="block text-xl font-black leading-none text-slate-900">{value}</span>
        <span className="mt-1 block truncate text-xs font-medium text-slate-500">{label}</span>
      </span>
      {active && <span className={`absolute inset-x-5 bottom-0 h-0.5 rounded-full ${t.bar}`} />}
    </button>
  );
}

function CompanyCard({ record }: { record: PmRecord }) {
  const d = record.data;
  const inactive = record.status === 'Inactive';
  return (
    <Link href={`/modules/${PM_DIRECTORY}/${record.id}`} className={`${PANEL} group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:border-slate-300 ${inactive ? 'opacity-70' : ''}`}>
      <div className="flex items-start gap-3.5 p-5 pb-4">
        <CompanyAvatar name={record.title} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 font-bold leading-snug text-slate-900 [overflow-wrap:anywhere] group-hover:text-[rgb(var(--accent))]">{record.title}</h3>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-[rgb(var(--accent))]" />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <AdvertisingBadge value={d.advertisingPermission} compact />
            {inactive && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">Inactive</span>}
          </div>
        </div>
      </div>
      <dl className="space-y-2 px-5 pb-5 text-sm">
        <InfoLine icon={UserRound} value={d.contactPerson} extra={d.contactRole} />
        <InfoLine icon={Phone} value={d.telephone} />
        <InfoLine icon={Mail} value={d.email} />
        <InfoLine icon={MapPin} value={d.officeAddress} />
      </dl>
      <div className="mt-auto border-t border-slate-100 bg-slate-50/70 px-5 py-2.5">
        <UpdatedStamp record={record} />
      </div>
    </Link>
  );
}

function InfoLine({ icon: Icon, value, extra }: { icon: any; value?: string; extra?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      <span className={`min-w-0 truncate ${value ? 'text-slate-600' : 'text-slate-300'}`}>
        {value ? String(value).replace(/\s*\n\s*/g, ', ') : '—'}{value && extra ? <span className="text-slate-400"> · {extra}</span> : null}
      </span>
    </div>
  );
}
