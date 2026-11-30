'use client';

import { useState } from 'react';
import { Banknote, Building, Check, ClipboardList, HandCoins, Pencil, Plus, ScrollText, UserRound, X } from 'lucide-react';
import { PM_REQUIREMENTS } from '@/lib/property-management';
import { FormLabel, FormModal, FormSection } from './Modal';
import { PANEL, PmPerms, PmRecord, UpdatedStamp } from './shared';

const CHEQUES = ['1', '2', '3', '4', '6', '12'];
const SUGGESTED = {
  docsIndividual: ['Passport copy', 'Visa copy', 'Emirates ID', 'Salary certificate', 'Bank statements (3 months)', 'Security deposit cheque'],
  docsCompany: ['Trade licence', 'Memorandum of Association', 'Power of attorney', 'Signatory passport & Emirates ID', 'VAT certificate', 'Establishment card']
};

const list = (v: unknown): string[] => (Array.isArray(v) ? v : []);

export const chequesLabel = (v: unknown) => {
  const c = list(v);
  return c.length ? `${c.join(', ')} cheque${c.length === 1 && c[0] === '1' ? '' : 's'}` : '';
};

/** The leasing requirements of one company, read-only with an Edit button. */
export function RequirementsPanel({ company, record, perms, onEdit, bare }: { company: PmRecord; record?: PmRecord; perms: PmPerms; onEdit: () => void; bare?: boolean }) {
  const d = record?.data || {};
  const allowed = record ? perms.edit : perms.create;
  const shell = bare ? '' : PANEL;

  if (!record) {
    return (
      <section className={`${shell} flex flex-col items-center px-6 py-10 text-center`}>
        <ClipboardList className="h-8 w-8 text-slate-300" />
        <p className="mt-2 text-sm font-semibold text-slate-700">No leasing requirements yet</p>
        <p className="mt-0.5 max-w-sm text-xs text-slate-500">Record what {company.title} asks for: documents, deposit, agency fee, payment terms and conditions.</p>
        {allowed && <button onClick={onEdit} className="btn-secondary mt-4 inline-flex items-center gap-2"><Plus className="h-4 w-4" />Add requirements</button>}
      </section>
    );
  }

  return (
    <section className={`${shell} overflow-hidden`}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-slate-900">Leasing requirements</h2>
          <UpdatedStamp record={record} />
        </div>
        {allowed && <button onClick={onEdit} className="btn-secondary inline-flex shrink-0 items-center gap-2 !py-1.5"><Pencil className="h-3.5 w-3.5" />Edit</button>}
      </div>
      <div className="grid grid-cols-2 gap-px bg-slate-100 xl:grid-cols-3">
        <Term label="Security deposit" value={d.securityDeposit} strong />
        <Term label="Agency fee" value={d.agencyFee} strong />
        <Term label="Other fees" value={d.otherFees} />
        <Term label="Cheques accepted" value={chequesLabel(d.cheques)} />
        <Term label="Minimum term" value={d.minimumTerm} />
        <Term label="Notice period" value={d.noticePeriod} />
      </div>
      <div className="grid gap-6 border-t border-slate-100 px-5 py-5 md:grid-cols-2">
        <DocList icon={UserRound} title="Documents · individual tenant" items={list(d.docsIndividual)} />
        <DocList icon={Building} title="Documents · company tenant" items={list(d.docsCompany)} />
      </div>
      <div className="grid gap-6 border-t border-slate-100 px-5 py-5 md:grid-cols-2">
        <TextBlock icon={Banknote} title="Payment terms" text={d.paymentTerms} />
        <TextBlock icon={ScrollText} title="Leasing conditions" text={d.leasingConditions} />
      </div>
    </section>
  );
}

function Term({ label, value, strong }: { label: string; value?: string; strong?: boolean }) {
  return (
    <div className="bg-white px-5 py-3.5">
      <p className="text-xs text-slate-400">{label}</p>
      <p className={`mt-0.5 text-sm [overflow-wrap:anywhere] ${value ? (strong ? 'font-bold text-slate-900' : 'font-medium text-slate-700') : 'text-slate-300'}`}>{value || '—'}</p>
    </div>
  );
}

function Heading({ icon: Icon, title }: { icon: any; title: string }) {
  return <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-500"><Icon className="h-3.5 w-3.5 text-slate-400" />{title}</h3>;
}

function DocList({ icon, title, items }: { icon: any; title: string; items: string[] }) {
  return (
    <div>
      <Heading icon={icon} title={title} />
      {items.length ? (
        <ul className="mt-2.5 space-y-1.5">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-2 text-sm text-slate-700 [overflow-wrap:anywhere]">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-3 w-3" /></span>{item}
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-slate-300">Not specified</p>}
    </div>
  );
}

function TextBlock({ icon, title, text }: { icon: any; title: string; text?: string }) {
  return (
    <div>
      <Heading icon={icon} title={title} />
      <p className={`mt-2 whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere] ${text ? 'text-slate-700' : 'text-slate-300'}`}>{text || 'Not specified'}</p>
    </div>
  );
}

export function RequirementsForm({ company, record, onClose, onSaved }: { company: PmRecord; record?: PmRecord; onClose: () => void; onSaved: (r: PmRecord) => void }) {
  const [form, setForm] = useState<Record<string, any>>(() => ({ ...(record?.data || {}) }));
  const [pending, setPending] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setSaving(true);
    setError('');
    try {
      const data: Record<string, any> = { ...form, companyId: company.id, companyName: company.title };
      // A document typed but not yet added with Enter / Add still counts.
      for (const k of Object.keys(SUGGESTED)) {
        const extra = (pending[k] || '').trim();
        data[k] = Array.from(new Set([...list(data[k]), ...(extra ? [extra] : [])]));
      }
      for (const k of Object.keys(data)) if (typeof data[k] === 'string') data[k] = data[k].trim();
      const res = await fetch(record ? `/api/records/${record.id}` : '/api/records', {
        method: record ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module: PM_REQUIREMENTS, data })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Could not save the requirements');
      onSaved(json.record);
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  }

  const text = (name: string, label: string, placeholder: string) => (
    <FormLabel label={label}><input className="input" disabled={saving} value={form[name] || ''} onChange={(e) => set(name, e.target.value)} placeholder={placeholder} /></FormLabel>
  );
  const area = (name: string, label: string, placeholder: string) => (
    <FormLabel label={label}><textarea rows={3} className="input resize-y" disabled={saving} value={form[name] || ''} onChange={(e) => set(name, e.target.value)} placeholder={placeholder} /></FormLabel>
  );
  const cheques = list(form.cheques);

  return (
    <FormModal title="Leasing requirements" subtitle={company.title} icon={ClipboardList} width="max-w-3xl" busy={saving} saving={saving} error={error} submitLabel="Save requirements" onSubmit={save} onClose={onClose}>
      <div className="space-y-7">
        <FormSection icon={HandCoins} title="Deposits & fees">
          <div className="grid gap-4 sm:grid-cols-3">
            {text('securityDeposit', 'Security deposit', 'e.g. 5% of annual rent')}
            {text('agencyFee', 'Agency fee', 'e.g. 5% + VAT, paid by tenant')}
            {text('otherFees', 'Other fees', 'e.g. AED 500 admin fee')}
          </div>
        </FormSection>
        <FormSection icon={Banknote} title="Payment & terms">
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-sm font-semibold text-slate-700">Number of cheques accepted</p>
              <div className="flex flex-wrap gap-2">
                {CHEQUES.map((c) => {
                  const on = cheques.includes(c);
                  return (
                    <button key={c} type="button" disabled={saving} aria-pressed={on} onClick={() => set('cheques', CHEQUES.filter((x) => (x === c ? !on : cheques.includes(x))))}
                      className={`h-9 min-w-[2.75rem] rounded-xl border px-3 text-sm font-semibold transition ${on ? 'border-[rgb(var(--accent))] bg-[rgb(var(--accent)/0.08)] text-[rgb(var(--accent))]' : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'}`}>{c}</button>
                  );
                })}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('minimumTerm', 'Minimum lease term', 'e.g. 1 year')}
              {text('noticePeriod', 'Notice period', 'e.g. 60 days before expiry')}
              {area('paymentTerms', 'Payment terms', 'Cheque payee, due dates, bank transfer details...')}
              {area('leasingConditions', 'Leasing conditions', 'Family only, no pets, early termination penalty...')}
            </div>
          </div>
        </FormSection>
        <FormSection icon={ClipboardList} title="Required leasing documents">
          <div className="grid gap-6 sm:grid-cols-2">
            {([['docsIndividual', 'Individual tenant'], ['docsCompany', 'Company tenant']] as const).map(([key, label]) => (
              <ItemEditor key={key} label={label} items={list(form[key])} suggestions={SUGGESTED[key]} draft={pending[key] || ''} disabled={saving}
                onDraft={(v) => setPending((p) => ({ ...p, [key]: v }))} onChange={(items) => set(key, items)} />
            ))}
          </div>
        </FormSection>
      </div>
    </FormModal>
  );
}

function ItemEditor({ label, items, suggestions, draft, disabled, onDraft, onChange }: { label: string; items: string[]; suggestions: string[]; draft: string; disabled: boolean; onDraft: (v: string) => void; onChange: (items: string[]) => void }) {
  function add() {
    const value = draft.trim();
    if (value && !items.includes(value)) onChange([...items, value]);
    onDraft('');
  }
  const left = suggestions.filter((s) => !items.includes(s));
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-slate-700">{label}</p>
      {items.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {items.map((item) => (
            <li key={item} className="flex items-center gap-2 rounded-xl bg-slate-50 py-1.5 pl-3 pr-1.5 text-sm text-slate-700">
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" /><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{item}</span>
              <button type="button" disabled={disabled} onClick={() => onChange(items.filter((i) => i !== item))} className="rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700" aria-label={`Remove ${item}`}><X className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input className="input" disabled={disabled} value={draft} aria-label={`Add a document for ${label.toLowerCase()}`} placeholder="Add a document..." onChange={(e) => onDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" disabled={disabled || !draft.trim()} onClick={add} className="btn-secondary shrink-0 disabled:opacity-50">Add</button>
      </div>
      {left.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {left.map((s) => (
            <button key={s} type="button" disabled={disabled} onClick={() => onChange([...items, s])} className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-500 transition hover:border-[rgb(var(--accent))] hover:text-[rgb(var(--accent))]"><Plus className="h-3 w-3" />{s}</button>
          ))}
        </div>
      )}
    </div>
  );
}
