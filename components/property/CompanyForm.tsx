'use client';

import { useEffect, useState } from 'react';
import { BadgeCheck, Ban, Building2, MapPin, UserRound, X } from 'lucide-react';
import { moduleMap, type ModuleField } from '@/lib/modules';
import { ADVERTISING_ALLOWED, ADVERTISING_NOT_ALLOWED, PM_DIRECTORY } from '@/lib/property-management';
import { Spinner } from '@/components/ui/Spinner';
import type { PmRecord } from './shared';

const SECTIONS: { title: string; icon: any; fields: string[] }[] = [
  { title: 'Company', icon: Building2, fields: ['companyName', 'website'] },
  { title: 'Contact', icon: UserRound, fields: ['contactPerson', 'contactRole', 'telephone', 'email'] },
  { title: 'Address & notes', icon: MapPin, fields: ['officeAddress', 'notes'] }
];

/** Add / edit a management company. Field labels / rules come from the pm-directory module config. */
export function CompanyForm({ record, onClose, onSaved }: { record?: PmRecord | null; onClose: () => void; onSaved: (record: PmRecord) => void }) {
  const module = moduleMap[PM_DIRECTORY];
  const fieldMap = Object.fromEntries(module.fields.map((f) => [f.name, f])) as Record<string, ModuleField>;
  const [form, setForm] = useState<Record<string, any>>(() => ({ ...(record?.data || {}), status: record?.status || module.defaultStatus }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [saving, onClose]);

  const set = (name: string, value: string) => setForm((f) => ({ ...f, [name]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.advertisingPermission) { setError('Choose an advertising permission.'); return; }
    setSaving(true);
    setError('');
    try {
      const payload = { ...form };
      for (const key of Object.keys(payload)) if (typeof payload[key] === 'string') payload[key] = payload[key].trim();
      const res = await fetch(record ? `/api/records/${record.id}` : '/api/records', {
        method: record ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: PM_DIRECTORY, status: payload.status, data: payload })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Could not save the company');
      onSaved(json.record);
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  }

  function renderField(name: string) {
    const field = fieldMap[name];
    if (!field) return null;
    const common = { id: `pm-${name}`, className: 'input', disabled: saving, value: form[name] || '', required: field.required, placeholder: field.placeholder };
    return (
      <div key={name} className={field.type === 'textarea' || field.colSpan === 2 ? 'sm:col-span-2' : ''}>
        <label htmlFor={`pm-${name}`} className="mb-1.5 block text-sm font-semibold text-slate-700">
          {field.label}{field.required && <span className="ml-0.5 text-rose-500">*</span>}
        </label>
        {field.type === 'textarea'
          ? <textarea {...common} rows={3} className="input resize-y" onChange={(e) => set(name, e.target.value)} />
          : <input {...common} type={field.type} onChange={(e) => set(name, e.target.value)} />}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="pm-form-title">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !saving && onClose()} />
      <form onSubmit={submit} className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]"><Building2 className="h-5 w-5" /></span>
          <div className="flex-1">
            <h2 id="pm-form-title" className="text-lg font-bold text-slate-900">{record ? 'Edit management company' : 'Add management company'}</h2>
            <p className="text-xs text-slate-500">Fields marked <span className="text-rose-500">*</span> are required.</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400">
                <section.icon className="h-3.5 w-3.5" />{section.title}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">{section.fields.map(renderField)}</div>
            </section>
          ))}

          <section>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400">
              <BadgeCheck className="h-3.5 w-3.5" />Advertising permission<span className="text-rose-500">*</span>
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Choice selected={form.advertisingPermission === ADVERTISING_ALLOWED} disabled={saving} onClick={() => set('advertisingPermission', ADVERTISING_ALLOWED)}
                icon={BadgeCheck} tone="emerald" title="Allowed" text="We may advertise their property listings" />
              <Choice selected={form.advertisingPermission === ADVERTISING_NOT_ALLOWED} disabled={saving} onClick={() => set('advertisingPermission', ADVERTISING_NOT_ALLOWED)}
                icon={Ban} tone="rose" title="Not allowed" text="Their listings must not be advertised" />
            </div>
          </section>

          <section>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">Status</h3>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {module.statuses.map((s) => (
                <button key={s} type="button" disabled={saving} onClick={() => set('status', s)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition ${form.status === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  {s}
                </button>
              ))}
            </div>
          </section>
        </div>

        {error && <p className="mx-6 mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={saving} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary inline-flex items-center justify-center gap-2">
            {saving && <Spinner size="sm" color="white" />}{record ? 'Save changes' : 'Add company'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Choice({ selected, disabled, onClick, icon: Icon, tone, title, text }: { selected: boolean; disabled: boolean; onClick: () => void; icon: any; tone: 'emerald' | 'rose'; title: string; text: string }) {
  const on = tone === 'emerald' ? 'border-emerald-400 bg-emerald-50 ring-2 ring-emerald-100' : 'border-rose-400 bg-rose-50 ring-2 ring-rose-100';
  const iconTone = tone === 'emerald' ? 'text-emerald-600' : 'text-rose-600';
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-pressed={selected}
      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${selected ? on : 'border-slate-200 bg-white hover:border-slate-300'}`}>
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${selected ? iconTone : 'text-slate-300'}`} />
      <span>
        <span className="block text-sm font-semibold text-slate-800">{title}</span>
        <span className="block text-xs text-slate-500">{text}</span>
      </span>
    </button>
  );
}
