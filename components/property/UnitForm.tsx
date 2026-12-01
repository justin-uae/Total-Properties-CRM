'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, CheckCircle2, Home, MapPinned, X } from 'lucide-react';
import { PM_PROPERTIES, PROPERTY_TYPES, UNIT_STATUSES } from '@/lib/property-management';
import { Spinner } from '@/components/ui/Spinner';
import type { PmRecord } from './shared';
import { sameText, unitAreas, type PmUnit } from './unit-shared';

/** Fields kept when using "Save & add another" — the next unit is usually in the same building. */
const CARRY_OVER = ['companyId', 'project', 'area', 'building', 'propertyType', 'facilities', 'parking'];
const NUMERIC = ['rent', 'sqm', 'parking'];

export function UnitForm({ unit, defaults, companies, units, lockCompany, onClose, onSaved }: {
  unit?: PmUnit | null;
  defaults?: Record<string, any>;
  companies: PmRecord[];
  /** Existing units, for project / area / building / facilities suggestions. */
  units: PmUnit[];
  lockCompany?: boolean;
  onClose: () => void;
  onSaved: (record: PmUnit) => void;
}) {
  const initial = () => ({ status: 'Available', ...(defaults || {}), ...(unit?.data || {}), ...(unit ? { status: unit.status } : {}) });
  const [form, setForm] = useState<Record<string, any>>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedCount, setSavedCount] = useState(0);
  // The location we filled in ourselves: it may be replaced when the project or building changes.
  // One the user typed (or the saved one, when editing) is never touched.
  const autoArea = useRef<string>(unit ? '' : String(defaults?.area || ''));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [saving, onClose]);

  const set = (name: string, value: any) => setForm((f) => ({ ...f, [name]: value }));

  // Suggestions narrow down as the user picks company → project → building.
  const suggest = useMemo(() => {
    const ofCompany = units.filter((u) => !form.companyId || u.data.companyId === form.companyId);
    const ofProject = ofCompany.filter((u) => !form.project || String(u.data.project || '').toLowerCase() === String(form.project).toLowerCase());
    const uniq = (list: unknown[]) => Array.from(new Set(list.map((v) => String(v || '').trim()).filter(Boolean))).sort();
    return {
      projects: uniq(ofCompany.map((u) => u.data.project)),
      areas: uniq((ofProject.length && form.project ? ofProject : units).map((u) => u.data.area)),
      buildings: uniq(ofProject.map((u) => u.data.building)),
      facilities: uniq(units.map((u) => u.data.facilities))
    };
  }, [units, form.companyId, form.project]);

  // A known building (else project) fills its location, but only when all its units agree on it:
  // a project such as "Bloom" spans several locations and guessing one gives wrong addresses.
  function setPlace(name: 'companyId' | 'project' | 'building', value: string) {
    const next: Record<string, any> = { ...form, [name]: value };
    if (!unit && (!form.area || form.area === autoArea.current)) {
      const ofProject = units.filter((u) => u.data.companyId === next.companyId && next.project && sameText(u.data.project, next.project));
      const ofBuilding = ofProject.filter((u) => next.building && sameText(u.data.building, next.building));
      const found = unitAreas(ofBuilding.length ? ofBuilding : ofProject);
      next.area = autoArea.current = found.length === 1 ? found[0] : '';
    }
    setForm(next);
  }

  // Easy mistake: pasting the company's office address instead of where the property is.
  const officeAddress = companies.find((c) => c.id === form.companyId)?.data.officeAddress;
  const isOfficeAddress = Boolean(form.area && officeAddress && sameText(form.area, officeAddress));

  async function save(addAnother: boolean) {
    setError('');
    setSaving(true);
    try {
      const data: Record<string, any> = {};
      for (const [k, v] of Object.entries(form)) {
        if (NUMERIC.includes(k)) {
          const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9.]/g, ''));
          if (String(v ?? '').trim() !== '' && Number.isFinite(n)) data[k] = n;
        } else if (typeof v === 'string') {
          if (v.trim()) data[k] = v.trim();
        } else if (v !== undefined && v !== null) data[k] = v;
      }
      data.companyName = companies.find((c) => c.id === data.companyId)?.title || data.companyName || '';
      const res = await fetch(unit ? `/api/records/${unit.id}` : '/api/records', {
        method: unit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: PM_PROPERTIES, status: data.status, data })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Could not save the unit');
      onSaved(json.record);
      if (addAnother) {
        autoArea.current = String(data.area || '');
        setForm((f) => ({ status: 'Available', ...Object.fromEntries(CARRY_OVER.map((k) => [k, f[k]])), area: data.area }));
        setSavedCount((n) => n + 1);
        setSaving(false);
        setTimeout(() => document.getElementById('unit-unitNo')?.focus(), 0);
      } else {
        onClose();
      }
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  }

  const input = (name: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input id={`unit-${name}`} className="input" disabled={saving} value={form[name] ?? ''} onChange={(e) => set(name, e.target.value)} {...props} />
  );

  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="unit-form-title">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !saving && onClose()} />
      <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]"><Home className="h-5 w-5" /></span>
          <div className="flex-1">
            <h2 id="unit-form-title" className="text-lg font-bold text-slate-900">{unit ? 'Edit unit' : 'Add unit'}</h2>
            <p className="text-xs text-slate-500">Fields marked <span className="text-rose-500">*</span> are required.</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <Section icon={MapPinned} title="Where">
            <Field label="Management company" required span>
              <select id="unit-companyId" className="input" disabled={saving || lockCompany} required value={form.companyId || ''} onChange={(e) => setPlace('companyId', e.target.value)}>
                <option value="">Select a company...</option>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </Field>
            <Field label="Project / community" required>
              <input id="unit-project" className="input" list="unit-projects" disabled={saving} required value={form.project ?? ''} onChange={(e) => setPlace('project', e.target.value)} placeholder="e.g. United Square" />
              <datalist id="unit-projects">{suggest.projects.map((v) => <option key={v} value={v} />)}</datalist>
            </Field>
            <Field label="Building / cluster" required>
              {input('building', { list: 'unit-buildings', required: true, placeholder: 'e.g. Oasis Tower, Toledo', onChange: (e) => setPlace('building', e.target.value) })}
              <datalist id="unit-buildings">{suggest.buildings.map((v) => <option key={v} value={v} />)}</datalist>
            </Field>
            <Field label="Property location" required span>
              {input('area', { list: 'unit-areas', required: true, placeholder: 'e.g. Khalidiya, Abu Dhabi', 'aria-describedby': 'unit-area-hint' })}
              <datalist id="unit-areas">{suggest.areas.map((v) => <option key={v} value={v} />)}</datalist>
              <p id="unit-area-hint" className={`mt-1.5 text-xs ${isOfficeAddress ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>
                {isOfficeAddress
                  ? 'This is the management company’s office address. Enter where the property itself is.'
                  : 'The area where this property is, not the management company’s office.'}
              </p>
            </Field>
          </Section>

          <Section icon={Building2} title="Unit">
            <Field label="Unit no." required>{input('unitNo', { required: true, placeholder: 'e.g. USR-C88O-17-1701' })}</Field>
            <Field label="Property type" required>
              <select id="unit-propertyType" className="input" disabled={saving} required value={form.propertyType || ''} onChange={(e) => set('propertyType', e.target.value)}>
                <option value="">Select...</option>
                {PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Description">{input('description', { placeholder: 'e.g. 3 bedrooms, C-3-Duplex' })}</Field>
            <Field label="Rent value (AED / year)">
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">AED</span>
                {input('rent', { inputMode: 'decimal', className: 'input !pl-12', placeholder: '0' })}
              </div>
            </Field>
            <Field label="Size (SQM)">{input('sqm', { inputMode: 'decimal', placeholder: '0' })}</Field>
            <Field label="No. of parking">{input('parking', { inputMode: 'numeric', placeholder: '0' })}</Field>
            <Field label="Security deposit (AED)">{input('securityDeposit', { placeholder: 'e.g. 5,000 or 5% of rent' })}</Field>
            <Field label="Charges / additional information" span>
              <textarea id="unit-charges" rows={2} className="input resize-y" disabled={saving} value={form.charges ?? ''} onChange={(e) => set('charges', e.target.value)} placeholder="e.g. Chiller AED 3,000 / year, admin fee AED 1,000" />
            </Field>
            <Field label="Facilities" span>
              {input('facilities', { list: 'unit-facilities', placeholder: 'e.g. Pool, Gym & Sauna' })}
              <datalist id="unit-facilities">{suggest.facilities.map((v) => <option key={v} value={v} />)}</datalist>
            </Field>
          </Section>

          <Section icon={CheckCircle2} title="Availability">
            <div className="sm:col-span-2 flex flex-wrap gap-2">
              {UNIT_STATUSES.map((s) => (
                <button key={s} type="button" disabled={saving} onClick={() => set('status', s)} aria-pressed={form.status === s}
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${form.status === s ? 'border-[rgb(var(--accent))] bg-[rgb(var(--accent)/0.08)] text-[rgb(var(--accent))]' : 'border-slate-200 text-slate-500 hover:border-slate-300 hover:text-slate-700'}`}>
                  {s}
                </button>
              ))}
            </div>
            <Field label="Status note">{input('statusNote', { placeholder: 'e.g. SD paid' })}</Field>
            <Field label="Notes" span>
              <textarea id="unit-notes" rows={2} className="input resize-y" disabled={saving} value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </Section>
        </div>

        {error && <p className="mx-6 mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
          {savedCount > 0 && <p className="mr-auto text-sm font-medium text-emerald-600">{savedCount} unit{savedCount === 1 ? '' : 's'} added</p>}
          <button type="button" onClick={onClose} disabled={saving} className="btn-secondary">{savedCount ? 'Done' : 'Cancel'}</button>
          {!unit && (
            <button type="button" disabled={saving} onClick={(e) => { const f = (e.currentTarget as HTMLButtonElement).form; if (f?.reportValidity()) save(true); }} className="btn-secondary">
              Save & add another
            </button>
          )}
          <button type="submit" disabled={saving} className="btn-primary inline-flex items-center justify-center gap-2">
            {saving && <Spinner size="sm" color="white" />}{unit ? 'Save changes' : 'Add unit'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400"><Icon className="h-3.5 w-3.5" />{title}</h3>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({ label, required, span, children }: { label: string; required?: boolean; span?: boolean; children: React.ReactNode }) {
  return (
    <div className={span ? 'sm:col-span-2' : ''}>
      <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}{required && <span className="ml-0.5 text-rose-500">*</span>}</span>
      {children}
    </div>
  );
}
