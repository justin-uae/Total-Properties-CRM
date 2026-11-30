'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Building2, CalendarPlus, Check, Clock, Copy, FileText, Globe, HandCoins, LayoutGrid, Mail, MapPin, Network, Pencil, Phone, Plus, StickyNote, Trash2, UserRound } from 'lucide-react';
import { PM_COMMISSIONS, PM_DIRECTORY, PM_DOCUMENTS, PM_PROPERTIES, PM_REQUIREMENTS } from '@/lib/property-management';
import { AvailabilityLists } from './AvailabilityLists';
import { DocumentLibrary } from './Documents';
import { PropertyTree } from './PropertyTree';
import { RequirementsForm, RequirementsPanel } from './Requirements';
import { PmUnit, unitSummary } from './unit-shared';
import { useUnitEditor } from './useUnitEditor';
import { Spinner } from '@/components/ui/Spinner';
import { CommissionLibrary, rateLabel } from './Commissions';
import { CompanyForm } from './CompanyForm';
import { AdvertisingBadge, CompanyAvatar, PANEL, PmPerms, PmRecord, timeAgo, websiteHref } from './shared';

type Tab = 'overview' | 'properties' | 'documents' | 'commission';

const TABS: { id: Tab; label: string; icon: any }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'properties', label: 'Property Availability', icon: Building2 },
  { id: 'documents', label: 'Documents & Requirements', icon: FileText },
  { id: 'commission', label: 'Commission Structure', icon: HandCoins }
];

const fmtDay = (v: string) => new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

export function ManagementProfile({ id, perms }: { id: string; perms: PmPerms }) {
  const router = useRouter();
  const [record, setRecord] = useState<PmRecord | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [units, setUnits] = useState<PmUnit[]>([]);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [docs, setDocs] = useState<PmRecord[]>([]);
  const [requirements, setRequirements] = useState<PmRecord | undefined>();
  const [commissions, setCommissions] = useState<PmRecord[]>([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [editRequirements, setEditRequirements] = useState(false);
  const areas = useMemo(() => Array.from(new Set(units.map((u) => String(u.data.area || '').trim()).filter(Boolean))).sort(), [units]);
  const editor = useUnitEditor({ companies: record ? [record] : [], units, setUnits, lockCompany: true });

  useEffect(() => {
    fetch(`/api/records/${id}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.record?.module !== PM_DIRECTORY) throw new Error(res.status === 403 ? 'You do not have access to this company.' : 'Company not found.');
        setRecord(json.record);
      })
      .catch((err) => setError(err.message));
    fetch(`/api/records?module=${PM_PROPERTIES}&companyId=${id}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { records: [] }))
      .then((json) => setUnits(json.records || []))
      .finally(() => setUnitsLoading(false));
    const children = (module: string) => fetch(`/api/records?module=${module}&companyId=${id}`, { cache: 'no-store' })
      .then(async (res) => { if (!res.ok) throw new Error('Could not load some details of this company. Refresh the page to try again.'); return (await res.json()).records || []; });
    Promise.all([children(PM_DOCUMENTS), children(PM_REQUIREMENTS), children(PM_COMMISSIONS)])
      .then(([d, r, c]) => { setDocs(d); setRequirements(r[0]); setCommissions(c); })
      .catch((err) => setError(err.message))
      .finally(() => setDocsLoading(false));
  }, [id]);

  async function remove() {
    setDeleting(true);
    const res = await fetch(`/api/records/${id}`, { method: 'DELETE' });
    if (res.ok) {
      router.push(`/modules/${PM_DIRECTORY}`);
      router.refresh();
    } else {
      const json = await res.json().catch(() => ({}));
      setError(json.message || 'Could not delete the company');
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  const back = (
    <Link href={`/modules/${PM_DIRECTORY}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-[rgb(var(--accent))]">
      <ArrowLeft className="h-4 w-4" />Management Directory
    </Link>
  );

  if (error && !record) return <div className="space-y-4">{back}<div className={`${PANEL} p-10 text-center text-slate-500`}>{error}</div></div>;
  if (!record) return <div className="flex justify-center py-24"><Spinner size="lg" /></div>;

  const d = record.data;
  const mainRate = commissions.find((c) => c.data.kind === 'Commission' && c.status === 'Active');
  const updatedAt = d.updatedAtIso || record.updatedAt;

  return (
    <div className="space-y-5">
      {back}

      {/* Header + tabs */}
      <div className={`${PANEL} overflow-hidden`}>
        <div className="relative">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[rgb(var(--accent)/0.07)] via-[rgb(var(--accent)/0.02)] to-transparent" />
          <div className="relative flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <CompanyAvatar name={record.title} size="lg" />
              <div className="min-w-0">
                <h1 className="text-xl font-black tracking-tight text-slate-900 [overflow-wrap:anywhere] sm:text-2xl">{record.title}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${record.status === 'Inactive' ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${record.status === 'Inactive' ? 'bg-slate-400' : 'bg-emerald-500'}`} />{record.status}
                  </span>
                  <AdvertisingBadge value={d.advertisingPermission} />
                </div>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              {perms.edit && (
                <button onClick={() => setEditing(true)} className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                  <Pencil className="h-4 w-4" />Edit
                </button>
              )}
              {perms.delete && (
                <button onClick={() => setConfirmDelete(true)} className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600" title="Delete company" aria-label="Delete company">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4" aria-label="Company sections">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
              className={`relative inline-flex shrink-0 items-center gap-2 px-3 py-3.5 text-sm font-semibold transition ${tab === t.id ? 'text-[rgb(var(--accent))]' : 'text-slate-500 hover:text-slate-800'}`}>
              <t.icon className="h-4 w-4" />{t.label}
              {tab === t.id && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[rgb(var(--accent))]" />}
            </button>
          ))}
        </nav>
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className={`space-y-5 ${tab === 'overview' ? '' : 'order-last lg:order-none'}`}>
          <section className={PANEL}>
            <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-bold text-slate-900">Contact details</h2>
            <div className="divide-y divide-slate-100">
              <Detail icon={UserRound} label="Contact person" value={d.contactPerson} sub={d.contactRole} />
              <Detail icon={Phone} label="Contact number" value={d.telephone} href={d.telephone ? `tel:${String(d.telephone).replace(/[^0-9+]/g, '')}` : undefined} copy />
              <Detail icon={Mail} label="Email" value={d.email} href={d.email ? `mailto:${d.email}` : undefined} copy />
              <Detail icon={Globe} label="Website" value={d.website} href={websiteHref(d.website)} external />
              <Detail icon={MapPin} label="Office address" value={d.officeAddress} multiline />
            </div>
          </section>
          <section className={`${PANEL} space-y-3 px-5 py-4 text-sm`}>
            <div className="flex items-center gap-2.5 text-slate-500"><CalendarPlus className="h-4 w-4 text-slate-400" />Added <span className="font-medium text-slate-700">{fmtDay(record.createdAt)}</span></div>
            <div className="flex items-center gap-2.5 text-slate-500" title={new Date(updatedAt).toLocaleString('en-GB')}>
              <Clock className="h-4 w-4 text-slate-400" />Updated <span className="font-medium text-slate-700">{timeAgo(updatedAt)}</span>
              {d.updatedByName && <>by <span className="font-medium text-slate-700">{d.updatedByName}</span></>}
            </div>
          </section>
        </aside>

        <div className="min-w-0">
          {tab === 'overview' ? (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                {TABS.slice(1).map((t) => (
                  <button key={t.id} onClick={() => setTab(t.id)} className={`${PANEL} group p-4 text-left transition hover:-translate-y-0.5 hover:border-slate-300`}>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]"><t.icon className="h-4 w-4" /></span>
                    <p className="mt-3 text-sm font-bold text-slate-900">{t.label}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {t.id === 'properties'
                        ? (unitsLoading ? 'Loading...' : `${units.length} unit${units.length === 1 ? '' : 's'} · ${unitSummary(units).open} available`)
                        : t.id === 'documents'
                          ? (docsLoading ? 'Loading...' : `${docs.length} document${docs.length === 1 ? '' : 's'} · requirements ${requirements ? 'added' : 'not added'}`)
                          : docsLoading ? 'Loading...' : mainRate ? `${rateLabel(mainRate.data)}${commissions.length > 1 ? ` · ${commissions.length} entries` : ''}` : commissions.length ? `${commissions.length} entr${commissions.length === 1 ? 'y' : 'ies'}` : 'No rates yet'}
                    </p>
                  </button>
                ))}
              </div>
              <section className={PANEL}>
                <h2 className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 text-sm font-bold text-slate-900"><StickyNote className="h-4 w-4 text-slate-400" />Notes</h2>
                <div className="px-5 py-4">
                  {d.notes
                    ? <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere]">{d.notes}</p>
                    : <p className="text-sm text-slate-400">No notes yet.{perms.edit && ' Use Edit to add anything worth remembering about this company.'}</p>}
                </div>
              </section>
            </div>
          ) : tab === 'properties' ? (
            <div className="space-y-5">
              <AvailabilityLists companyId={record.id} companies={[record]} perms={perms} />
              <section className="space-y-3">
                {unitsLoading ? (
                  <div className="flex justify-center py-10"><Spinner /></div>
                ) : units.length ? (
                  <PropertyTree units={units} companies={new Map([[record.id, record]])} perms={perms} actions={editor.actions} companyId={record.id} />
                ) : (
                  <div className={`${PANEL} flex flex-col items-center px-6 py-10 text-center`}>
                    <Network className="h-7 w-7 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">No units yet</p>
                    <p className="mt-0.5 text-xs text-slate-500">Add the units from this company’s availability list.</p>
                    {perms.create && <button onClick={() => editor.actions.onAdd({ companyId: record.id })} className="btn-primary mt-4 inline-flex items-center gap-2"><Plus className="h-4 w-4" />Add Unit</button>}
                  </div>
                )}
              </section>
            </div>
          ) : tab === 'documents' ? (
            docsLoading ? (
              <div className="flex justify-center py-12"><Spinner /></div>
            ) : (
              <div className="space-y-5">
                <RequirementsPanel company={record} record={requirements} perms={perms} onEdit={() => setEditRequirements(true)} />
                <DocumentLibrary docs={docs} setDocs={setDocs} loading={false} companies={[record]} companyId={record.id} areas={areas} perms={perms} />
              </div>
            )
          ) : (
            <CommissionLibrary records={commissions} setRecords={setCommissions} loading={docsLoading} companies={[record]} companyId={record.id} areas={areas} perms={perms} />
          )}
        </div>
      </div>

      {editor.element}

      {editRequirements && (
        <RequirementsForm company={record} record={requirements} onClose={() => setEditRequirements(false)} onSaved={(r) => { setEditRequirements(false); setRequirements(r); }} />
      )}

      {editing && (
        <CompanyForm record={record} onClose={() => setEditing(false)} onSaved={(r) => { setEditing(false); setRecord(r); }} />
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !deleting && setConfirmDelete(false)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><Trash2 className="h-5 w-5" /></span>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Delete this company?</h2>
            <p className="mt-1 text-sm text-slate-500"><span className="font-semibold text-slate-700">{record.title}</span> will be removed from the directory{units.length || docs.length ? <>, together with its <span className="font-semibold text-slate-700">{units.length} unit{units.length === 1 ? '' : 's'}</span> and <span className="font-semibold text-slate-700">{docs.length} document{docs.length === 1 ? '' : 's'}</span></> : ''}, including any availability lists, leasing requirements and commission details. This can't be undone.</p>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setConfirmDelete(false)} disabled={deleting} className="btn-secondary">Cancel</button>
              <button onClick={remove} disabled={deleting} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700">
                {deleting && <Spinner size="sm" color="white" />}Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Detail({ icon: Icon, label, value, sub, href, external, multiline, copy }: { icon: any; label: string; value?: string; sub?: string; href?: string; external?: boolean; multiline?: boolean; copy?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="group flex gap-3 px-5 py-3.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-400">{label}</p>
        {value && href
          ? <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined} className="block text-sm font-medium text-slate-800 [overflow-wrap:anywhere] hover:text-[rgb(var(--accent))]">{value}</a>
          : <p className={`text-sm font-medium [overflow-wrap:anywhere] ${value ? 'text-slate-800' : 'text-slate-300'} ${multiline ? 'whitespace-pre-wrap' : ''}`}>{value || '—'}</p>}
        {value && sub && <p className="text-xs text-slate-500">{sub}</p>}
      </div>
      {copy && value && (
        <button type="button" onClick={() => { navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}
          className="h-7 w-7 shrink-0 rounded-lg text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-slate-600 focus:opacity-100 group-hover:opacity-100" title="Copy" aria-label={`Copy ${label.toLowerCase()}`}>
          {copied ? <Check className="mx-auto h-3.5 w-3.5 text-emerald-600" /> : <Copy className="mx-auto h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
}
