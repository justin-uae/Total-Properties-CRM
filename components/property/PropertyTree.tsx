'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Building2, ChevronRight, Copy, ExternalLink, Layers, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { PM_DIRECTORY } from '@/lib/property-management';
import { CompanyAvatar, PANEL, PmPerms, PmRecord, UpdatedStamp } from './shared';
import { fmtAed, fmtDeposit, fmtNum, groupCompanies, groupProjects, OPEN_STATUSES, PmUnit, ProjectNode, unitAreas, UnitStatusPill } from './unit-shared';

export type TreeActions = {
  onAdd: (defaults: Record<string, any>) => void;
  onEdit: (unit: PmUnit) => void;
  onDuplicate: (unit: PmUnit) => void;
  onDelete: (unit: PmUnit) => void;
};

/** A selectable place in the explorer: everything, a company, a project or a building. */
type NavNode = {
  key: string;
  kind: 'root' | 'company' | 'project' | 'building';
  label: string;
  units: PmUnit[];
  companyId?: string;
  project?: ProjectNode;
  building?: string;
  children: NavNode[];
};

const STATUS_DOT: Record<string, string> = {
  Available: 'bg-emerald-500',
  'Special Rate': 'bg-violet-500',
  'Under Offer': 'bg-amber-500',
  Reserved: 'bg-sky-500',
  Booked: 'bg-indigo-500',
  Rented: 'bg-slate-300',
  'Not Available': 'bg-rose-400'
};

/** One location in full; several as a short list. */
function areaLabel(units: PmUnit[]) {
  const areas = unitAreas(units);
  return areas.length > 1 ? `${areas.length} locations: ${areas.join(' / ')}` : areas[0] || '';
}
/** The location to prefill, only when there is no doubt about it. */
function onlyArea(units: PmUnit[]) {
  const areas = unitAreas(units);
  return areas.length === 1 ? areas[0] : undefined;
}

const openCount = (units: PmUnit[]) => units.filter((u) => OPEN_STATUSES.includes(u.status)).length;

/**
 * Property explorer. Left: the tree (Company → Project → Building) for navigation.
 * Right: the selected branch's units, grouped by building. With `companyId` (a company
 * profile) the tree starts at that company's projects.
 */
export function PropertyTree({ units, companies, perms, actions, companyId }: {
  units: PmUnit[];
  companies: Map<string, PmRecord>;
  perms: PmPerms;
  actions: TreeActions;
  companyId?: string;
}) {
  const root = useMemo<NavNode>(() => {
    const projectNodes = (cId: string, ps: ProjectNode[]): NavNode[] => ps.map((p) => ({
      key: p.key, kind: 'project', label: p.name, units: p.units, companyId: cId, project: p,
      children: p.buildings.map((b) => ({ key: b.key, kind: 'building', label: b.name, units: b.units, companyId: cId, project: p, building: b.name, children: [] }))
    }));
    if (companyId) {
      const company = companies.get(companyId);
      return { key: 'root', kind: 'company', label: company?.title || 'All projects', units, companyId, children: projectNodes(companyId, groupProjects(units, `c:${companyId}`)) };
    }
    const name = (id: string, u: PmUnit[]) => companies.get(id)?.title || u[0]?.data.companyName || 'Unknown company';
    const list = groupCompanies(units)
      .map((c) => ({ key: c.key, kind: 'company' as const, label: name(c.companyId, c.units), units: c.units, companyId: c.companyId, children: projectNodes(c.companyId, c.projects) }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return { key: 'root', kind: 'root', label: 'All properties', units, children: list };
  }, [units, companies, companyId]);

  const index = useMemo(() => {
    const map = new Map<string, { node: NavNode; trail: NavNode[] }>();
    const walk = (n: NavNode, trail: NavNode[]) => { map.set(n.key, { node: n, trail }); n.children.forEach((c) => walk(c, [...trail, n])); };
    walk(root, []);
    return map;
  }, [root]);

  const [selected, setSelected] = useState('root');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // Filters can remove the selected branch — fall back to everything.
  useEffect(() => { if (!index.has(selected)) setSelected('root'); }, [index, selected]);
  const current = index.get(selected) || index.get('root')!;

  function select(key: string) {
    setSelected(key);
    const trail = index.get(key)?.trail || [];
    setExpanded((prev) => new Set([...Array.from(prev), ...trail.map((t) => t.key), key]));
  }
  const toggle = (key: string) => setExpanded((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  // Inside a company profile the pane is narrower, so the side tree waits for a wider screen.
  const wide = companyId
    ? { grid: '2xl:grid-cols-[16rem_minmax(0,1fr)]', nav: '2xl:sticky 2xl:top-4 2xl:block 2xl:max-h-[calc(100vh-2rem)] 2xl:overflow-y-auto', select: '2xl:hidden' }
    : { grid: 'lg:grid-cols-[17rem_minmax(0,1fr)]', nav: 'lg:sticky lg:top-4 lg:block lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto', select: 'lg:hidden' };

  return (
    <div className={`grid gap-5 ${wide.grid}`}>
      {/* Navigation tree */}
      <nav className={`${PANEL} hidden self-start p-2 ${wide.nav}`} aria-label="Properties">
        <NavItem node={root} depth={0} selected={selected} expanded={expanded} onSelect={select} onToggle={toggle} companies={companies} isRoot />
      </nav>

      {/* Mobile: the same tree as one dropdown */}
      <select className={`input ${wide.select}`} value={selected} onChange={(e) => select(e.target.value)} aria-label="Show">
        {Array.from(index.values()).map(({ node, trail }) => (
          <option key={node.key} value={node.key}>{'   '.repeat(trail.length)}{node.label} ({node.units.length})</option>
        ))}
      </select>

      <div className="min-w-0 space-y-4">
        <SelectionHeader node={current.node} trail={current.trail} onSelect={select} companies={companies} perms={perms} actions={actions} />
        <UnitGroups node={current.node} companies={companies} showCompany={!companyId && current.node.kind === 'root'} perms={perms} actions={actions} onSelect={select} />
      </div>
    </div>
  );
}

// ─── Navigation tree ────────────────────────────────────────────────────────

function NavItem({ node, depth, selected, expanded, onSelect, onToggle, companies, isRoot }: {
  node: NavNode; depth: number; selected: string; expanded: Set<string>; onSelect: (k: string) => void; onToggle: (k: string) => void; companies: Map<string, PmRecord>; isRoot?: boolean;
}) {
  const open = isRoot || expanded.has(node.key);
  const active = selected === node.key;
  const hasChildren = node.children.length > 0;
  return (
    <div>
      <div className={`group flex items-center gap-1 rounded-lg pr-2 transition ${active ? 'bg-[rgb(var(--accent)/0.1)]' : 'hover:bg-slate-50'}`}>
        {!isRoot && (
          <button onClick={() => hasChildren && onToggle(node.key)} className={`flex h-8 w-6 shrink-0 items-center justify-center text-slate-400 ${hasChildren ? 'hover:text-slate-700' : 'invisible'}`} aria-label={open ? 'Collapse' : 'Expand'} tabIndex={hasChildren ? 0 : -1}>
            <ChevronRight className={`h-3.5 w-3.5 transition ${open ? 'rotate-90' : ''}`} />
          </button>
        )}
        <button onClick={() => onSelect(node.key)} className={`flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left text-sm ${isRoot ? 'pl-2' : ''}`}>
          <NavIcon node={node} companies={companies} />
          <span className={`line-clamp-2 min-w-0 flex-1 leading-snug ${active ? 'font-semibold text-[rgb(var(--accent))]' : node.kind === 'building' ? 'text-slate-600' : 'font-medium text-slate-800'}`} title={node.label}>{node.label}</span>
          <span className={`shrink-0 text-[11px] font-semibold tabular-nums ${active ? 'text-[rgb(var(--accent))]' : 'text-slate-400'}`}>{node.units.length}</span>
        </button>
      </div>
      {open && hasChildren && (
        <div className={isRoot ? 'mt-1 space-y-0.5' : 'ml-[1.05rem] space-y-0.5 border-l border-slate-200 pl-1.5'}>
          {node.children.map((c) => <NavItem key={c.key} node={c} depth={depth + 1} selected={selected} expanded={expanded} onSelect={onSelect} onToggle={onToggle} companies={companies} />)}
        </div>
      )}
    </div>
  );
}

function NavIcon({ node, companies }: { node: NavNode; companies: Map<string, PmRecord> }) {
  if (node.kind === 'company') {
    const name = companies.get(node.companyId || '')?.title || node.label;
    return <CompanyAvatar name={name} size="xs" />;
  }
  if (node.kind === 'project') return <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-500" />;
  if (node.kind === 'building') return <Building2 className="h-3.5 w-3.5 shrink-0 text-sky-500" />;
  return <Layers className="h-4 w-4 shrink-0 text-slate-400" />;
}

// ─── Right pane ─────────────────────────────────────────────────────────────

function SelectionHeader({ node, trail, onSelect, companies, perms, actions }: {
  node: NavNode; trail: NavNode[]; onSelect: (k: string) => void; companies: Map<string, PmRecord>; perms: PmPerms; actions: TreeActions;
}) {
  const rents = node.units.map((u) => Number(u.data.rent)).filter((n) => Number.isFinite(n) && n > 0);
  const min = rents.length ? Math.min(...rents) : 0;
  const max = rents.length ? Math.max(...rents) : 0;
  const open = openCount(node.units);
  const company = node.companyId ? companies.get(node.companyId) : undefined;
  const addDefaults = { companyId: node.companyId, project: node.project?.name, area: node.project ? onlyArea(node.units) : undefined, building: node.building, propertyType: node.kind === 'building' ? node.units[0]?.data.propertyType : undefined, facilities: node.kind === 'building' ? node.units[0]?.data.facilities : undefined };
  const subtitle = node.kind === 'project' ? areaLabel(node.units) : node.kind === 'building' ? [node.project?.name, areaLabel(node.units)].filter(Boolean).join(' · ') : '';

  return (
    <div className={`${PANEL} p-5`}>
      {trail.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1 text-xs text-slate-400">
          {trail.map((t) => (
            <span key={t.key} className="inline-flex items-center gap-1">
              <button onClick={() => onSelect(t.key)} className="font-medium hover:text-[rgb(var(--accent))]">{t.label}</button>
              <ChevronRight className="h-3 w-3" />
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl font-black tracking-tight text-slate-900 [overflow-wrap:anywhere]">{node.label}</h2>
          {subtitle && <p className="mt-0.5 flex items-start gap-1 text-sm text-slate-500"><MapPin className="mt-[3px] h-3.5 w-3.5 shrink-0" /><span className="[overflow-wrap:anywhere]">{subtitle}</span></p>}
        </div>
        <div className="flex shrink-0 gap-2">
          {company && node.kind === 'company' && node.key !== 'root' && (
            <Link href={`/modules/${PM_DIRECTORY}/${company.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">
              <ExternalLink className="h-4 w-4" />Profile
            </Link>
          )}
          {perms.create && node.kind !== 'root' && (
            <button onClick={() => actions.onAdd(addDefaults)} className="btn-primary inline-flex h-9 items-center gap-1.5 !py-0">
              <Plus className="h-4 w-4" />Add unit here
            </button>
          )}
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Units" value={String(node.units.length)} />
        <Stat label="Available" value={String(open)} tone="text-emerald-600" />
        <Stat label="Lowest rent" value={min ? `AED ${fmtAed(min)}` : '—'} />
        <Stat label="Highest rent" value={max ? `AED ${fmtAed(max)}` : '—'} />
      </dl>
    </div>
  );
}

function Stat({ label, value, tone = 'text-slate-900' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3.5 py-2.5">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-0.5 truncate text-base font-bold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

/** The selected branch's units, one panel per building. */
function UnitGroups({ node, companies, showCompany, perms, actions, onSelect }: {
  node: NavNode; companies: Map<string, PmRecord>; showCompany: boolean; perms: PmPerms; actions: TreeActions; onSelect: (k: string) => void;
}) {
  const buildings = useMemo(() => {
    const out: NavNode[] = [];
    const walk = (n: NavNode) => (n.kind === 'building' ? out.push(n) : n.children.forEach(walk));
    walk(node);
    return out;
  }, [node]);
  const hasActions = perms.edit || perms.create || perms.delete;

  return (
    <div className="space-y-4">
      {buildings.map((b) => (
        <section key={b.key} className={`${PANEL} overflow-hidden`}>
          <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600"><Building2 className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              {node.kind === 'building'
                ? <h3 className="truncate text-sm font-bold text-slate-900">Units</h3>
                : <button onClick={() => onSelect(b.key)} className="block max-w-full truncate text-left text-sm font-bold text-slate-900 hover:text-[rgb(var(--accent))]">{b.label}</button>}
              <p className="truncate text-xs text-slate-500">
                {showCompany && <>{companies.get(b.companyId || '')?.title || b.units[0]?.data.companyName} · </>}
                {[b.project?.name, areaLabel(b.units)].filter(Boolean).join(' · ')}
              </p>
            </div>
            <span className="hidden shrink-0 text-xs text-slate-500 sm:block">
              {b.units.length} unit{b.units.length === 1 ? '' : 's'}{openCount(b.units) > 0 && <> · <span className="font-semibold text-emerald-600">{openCount(b.units)} available</span></>}
            </span>
          </header>

          {/* Column labels (desktop) */}
          <div className="hidden grid-cols-[minmax(0,1fr)_5.5rem_3.25rem_3.75rem_7.25rem_5.5rem] gap-3 bg-slate-50/70 px-5 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 md:grid">
            <span>Unit</span><span className="text-right">Rent (AED)</span><span className="text-right">SQM</span><span className="text-center">Parking</span><span>Status</span><span />
          </div>
          <ul className="divide-y divide-slate-100">
            {b.units.map((u) => <UnitRow key={u.id} unit={u} showArea={unitAreas(b.units).length > 1} perms={perms} actions={actions} hasActions={hasActions} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

function UnitRow({ unit, showArea, perms, actions, hasActions }: { unit: PmUnit; showArea: boolean; perms: PmPerms; actions: TreeActions; hasActions: boolean }) {
  const d = unit.data;
  const closed = ['Rented', 'Not Available'].includes(unit.status);
  const rent = fmtAed(d.rent);
  const buttons = hasActions && (
    <div className="flex justify-end gap-0.5">
      {perms.edit && <RowAction title="Edit unit" onClick={() => actions.onEdit(unit)}><Pencil className="h-3.5 w-3.5" /></RowAction>}
      {perms.create && <RowAction title="Duplicate unit" onClick={() => actions.onDuplicate(unit)}><Copy className="h-3.5 w-3.5" /></RowAction>}
      {perms.delete && <RowAction title="Delete unit" danger onClick={() => actions.onDelete(unit)}><Trash2 className="h-3.5 w-3.5" /></RowAction>}
    </div>
  );

  return (
    <li className={`group px-5 py-3 transition hover:bg-slate-50/70 ${closed ? 'opacity-55 hover:opacity-100' : ''}`}>
      {/* Desktop: one aligned row */}
      <div className="hidden grid-cols-[minmax(0,1fr)_5.5rem_3.25rem_3.75rem_7.25rem_5.5rem] items-center gap-3 md:grid">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[unit.status] || 'bg-slate-300'}`} aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{[d.propertyType, d.description].filter(Boolean).join(' · ') || 'Unit'}</p>
            <p className="font-mono text-xs text-slate-500 [overflow-wrap:anywhere]">{d.unitNo}</p>
            {showArea && <UnitArea area={d.area} />}
            {d.facilities && <p className="mt-0.5 text-xs text-slate-500 [overflow-wrap:anywhere]">{d.facilities}</p>}
            <UnitTerms data={d} />
            <UpdatedStamp record={unit} className="mt-1 !text-[11px]" />
          </div>
        </div>
        <p className="text-right text-sm font-bold tabular-nums text-slate-900">{rent || <span className="font-normal text-slate-300">—</span>}</p>
        <p className="text-right text-sm tabular-nums text-slate-600">{fmtNum(d.sqm) || '—'}</p>
        <p className="text-center text-sm tabular-nums text-slate-600">{fmtNum(d.parking) || '—'}</p>
        <div><UnitStatusPill status={unit.status} note={d.statusNote} /></div>
        <div className="opacity-0 transition focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">{buttons}</div>
      </div>

      {/* Mobile: stacked */}
      <div className="md:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{[d.propertyType, d.description].filter(Boolean).join(' · ') || 'Unit'}</p>
            <p className="truncate font-mono text-[11px] text-slate-400">{d.unitNo}</p>
            {showArea && <UnitArea area={d.area} />}
          </div>
          <UnitStatusPill status={unit.status} note={d.statusNote} />
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            <span className="font-bold text-slate-900">{rent ? `AED ${rent}` : 'Rent on request'}</span>
            {fmtNum(d.sqm) && <> · {fmtNum(d.sqm)} sqm</>}
            {d.parking !== undefined && d.parking !== '' && <> · {fmtNum(d.parking)} parking</>}
          </p>
          {buttons}
        </div>
        {d.facilities && <p className="mt-1 truncate text-xs text-slate-500">{d.facilities}</p>}
        <UnitTerms data={d} />
        <UpdatedStamp record={unit} className="mt-1 !text-[11px]" />
      </div>
    </li>
  );
}

/** Shown per unit only when the units of one building don't share a location. */
function UnitArea({ area }: { area?: string }) {
  return <p className="mt-0.5 flex items-start gap-1 text-xs text-slate-500"><MapPin className="mt-0.5 h-3 w-3 shrink-0" /><span className="[overflow-wrap:anywhere]">{area || 'No location'}</span></p>;
}

/** Security deposit and charges, only when filled in. */
function UnitTerms({ data }: { data: Record<string, any> }) {
  const deposit = fmtDeposit(data.securityDeposit);
  return (
    <>
      {deposit && <p className="mt-0.5 text-xs text-slate-500 [overflow-wrap:anywhere]"><span className="font-semibold text-slate-600">Security deposit:</span> {deposit}</p>}
      {data.charges && <p className="mt-0.5 whitespace-pre-line text-xs text-slate-500 [overflow-wrap:anywhere]"><span className="font-semibold text-slate-600">Charges / info:</span> {data.charges}</p>}
    </>
  );
}

function RowAction({ title, onClick, danger, children }: { title: string; onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={title} aria-label={title} className={`flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition ${danger ? 'hover:bg-rose-50 hover:text-rose-600' : 'hover:bg-slate-200/60 hover:text-slate-700'}`}>
      {children}
    </button>
  );
}
