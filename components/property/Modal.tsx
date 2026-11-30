'use client';

import { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import { Spinner } from '@/components/ui/Spinner';

/** Form modal: fixed header and footer, scrolling body. Esc and the backdrop close it unless busy. */
export function FormModal({ title, subtitle, icon: Icon, width = 'max-w-2xl', busy, saving, error, submitLabel, onSubmit, onClose, children }: {
  title: string; subtitle?: string; icon: any; width?: string; busy: boolean; saving: boolean; error?: string; submitLabel: string;
  onSubmit: () => void; onClose: () => void; children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [busy, onClose]);

  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <form onSubmit={(e) => { e.preventDefault(); if (!busy) onSubmit(); }} className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${width}`}>
        <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgb(var(--accent)/0.1)] text-[rgb(var(--accent))]"><Icon className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {error && <p className="mx-6 mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary inline-flex items-center justify-center gap-2">{saving && <Spinner size="sm" color="white" />}{submitLabel}</button>
        </div>
      </form>
    </div>
  );
}

export function DeleteModal({ title, body, busy, onConfirm, onClose }: { title: string; body: React.ReactNode; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !busy && onClose()} />
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><Trash2 className="h-5 w-5" /></span>
        <h2 className="mt-4 text-lg font-bold text-slate-900 [overflow-wrap:anywhere]">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{body}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} disabled={busy} className="btn-secondary">Cancel</button>
          <button onClick={onConfirm} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700">
            {busy && <Spinner size="sm" color="white" />}Delete
          </button>
        </div>
      </div>
    </div>
  );
}

export function FormLabel({ label, required, hint, className = '', children }: { label: string; required?: boolean; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-semibold text-slate-700">{label}{required && <span className="ml-0.5 text-rose-500">*</span>}{hint && <span className="ml-1.5 font-normal text-slate-400">{hint}</span>}</span>
      {children}
    </label>
  );
}

export function FormSection({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400"><Icon className="h-3.5 w-3.5" />{title}</h3>
      {children}
    </section>
  );
}
