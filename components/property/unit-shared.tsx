'use client';

import type { PmRecord } from './shared';

export type PmUnit = PmRecord;

const STATUS_TONES: Record<string, string> = {
  Available: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'Special Rate': 'bg-violet-50 text-violet-700 ring-violet-200',
  'Under Offer': 'bg-amber-50 text-amber-700 ring-amber-200',
  Reserved: 'bg-sky-50 text-sky-700 ring-sky-200',
  Booked: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  Rented: 'bg-slate-100 text-slate-600 ring-slate-200',
  'Not Available': 'bg-rose-50 text-rose-700 ring-rose-200'
};

/** Statuses that count as "can still be offered to a client". */
export const OPEN_STATUSES = ['Available', 'Special Rate'];

export function UnitStatusPill({ status, note }: { status: string; note?: string }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${STATUS_TONES[status] || STATUS_TONES.Rented}`} title={note || undefined}>
      {status}{note ? <span className="ml-1 font-normal opacity-75">· {note}</span> : null}
    </span>
  );
}

export function fmtAed(value: unknown) {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n) || n === 0) return '';
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/** Security deposit is free text: a plain amount reads as AED, "5% of rent" stays as typed. */
export function fmtDeposit(value: unknown) {
  const s = String(value ?? '').trim();
  return /^[\d,]+(\.\d+)?$/.test(s) ? `AED ${fmtAed(s) || '0'}` : s;
}

export function fmtNum(value: unknown) {
  if (value === '' || value === null || value === undefined) return '';
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(value);
}

export type BuildingNode = { key: string; name: string; units: PmUnit[] };
export type ProjectNode = { key: string; name: string; buildings: BuildingNode[]; units: PmUnit[] };
export type CompanyNode = { key: string; companyId: string; projects: ProjectNode[]; units: PmUnit[] };

const norm = (s: unknown) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
/** Same place name, ignoring case and spacing. */
export const sameText = (a: unknown, b: unknown) => norm(a) === norm(b);

/** Every distinct location among the units. A project can span several (e.g. Bloom: Al Bateen, JVC Dubai). */
export function unitAreas(units: PmUnit[]): string[] {
  const seen = new Map<string, string>();
  for (const u of units) {
    const area = String(u.data.area || '').trim();
    if (area && !seen.has(norm(area))) seen.set(norm(area), area);
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });

/** Groups a project's / company's units into project → building, matching names case-insensitively. */
export function groupProjects(units: PmUnit[], prefix: string): ProjectNode[] {
  const projects = new Map<string, ProjectNode>();
  for (const u of units) {
    const pName = String(u.data.project || 'No project').trim();
    const pKey = `${prefix}/p:${norm(pName)}`;
    let p = projects.get(pKey);
    if (!p) projects.set(pKey, (p = { key: pKey, name: pName, buildings: [], units: [] }));
    p.units.push(u);
    const bName = String(u.data.building || 'No building').trim();
    const bKey = `${pKey}/b:${norm(bName)}`;
    let b = p.buildings.find((x) => x.key === bKey);
    if (!b) p.buildings.push((b = { key: bKey, name: bName, units: [] }));
    b.units.push(u);
  }
  const list = Array.from(projects.values()).sort(byName);
  for (const p of list) {
    p.buildings.sort(byName);
    for (const b of p.buildings) b.units.sort((x, y) => String(x.data.unitNo || '').localeCompare(String(y.data.unitNo || ''), undefined, { numeric: true }));
  }
  return list;
}

export function groupCompanies(units: PmUnit[]): CompanyNode[] {
  const byCompany = new Map<string, PmUnit[]>();
  for (const u of units) {
    const id = String(u.data.companyId || '');
    byCompany.set(id, [...(byCompany.get(id) || []), u]);
  }
  return Array.from(byCompany.entries()).map(([companyId, list]) => ({ key: `c:${companyId}`, companyId, units: list, projects: groupProjects(list, `c:${companyId}`) }));
}

export function unitSummary(units: PmUnit[]) {
  return { total: units.length, open: units.filter((u) => OPEN_STATUSES.includes(u.status)).length };
}
