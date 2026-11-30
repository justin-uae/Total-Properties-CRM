'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Spinner } from '@/components/ui/Spinner';
import { UnitForm } from './UnitForm';
import type { PmRecord } from './shared';
import type { TreeActions } from './PropertyTree';
import type { PmUnit } from './unit-shared';

/** Add / edit / duplicate / delete units, shared by the Property Availability page and company profiles. */
export function useUnitEditor({ companies, units, setUnits, lockCompany }: {
  companies: PmRecord[];
  units: PmUnit[];
  setUnits: React.Dispatch<React.SetStateAction<PmUnit[]>>;
  lockCompany?: boolean;
}) {
  const [form, setForm] = useState<{ unit?: PmUnit; defaults?: Record<string, any> } | null>(null);
  const [toDelete, setToDelete] = useState<PmUnit | null>(null);
  const [deleting, setDeleting] = useState(false);

  const actions: TreeActions = {
    onAdd: (defaults) => setForm({ defaults }),
    onEdit: (unit) => setForm({ unit }),
    onDuplicate: (unit) => {
      const { unitNo: _unitNo, updatedById: _a, updatedByName: _b, updatedAtIso: _c, ...rest } = unit.data;
      setForm({ defaults: { ...rest, status: unit.status } });
    },
    onDelete: (unit) => setToDelete(unit)
  };

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    const res = await fetch(`/api/records/${toDelete.id}`, { method: 'DELETE' });
    setDeleting(false);
    if (!res.ok) { alert('Could not delete the unit'); return; }
    setUnits((prev) => prev.filter((u) => u.id !== toDelete.id));
    setToDelete(null);
  }

  const element = (
    <>
      {form && (
        <UnitForm unit={form.unit} defaults={form.defaults} companies={companies} units={units} lockCompany={lockCompany}
          onClose={() => setForm(null)}
          onSaved={(record) => setUnits((prev) => (prev.some((u) => u.id === record.id) ? prev.map((u) => (u.id === record.id ? record : u)) : [record, ...prev]))} />
      )}
      {toDelete && (
        <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !deleting && setToDelete(null)} />
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><Trash2 className="h-5 w-5" /></span>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Delete unit {toDelete.data.unitNo}?</h2>
            <p className="mt-1 text-sm text-slate-500">{[toDelete.data.building, toDelete.data.project].filter(Boolean).join(', ')}. This can't be undone.</p>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} disabled={deleting} className="btn-secondary">Cancel</button>
              <button onClick={confirmDelete} disabled={deleting} className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700">
                {deleting && <Spinner size="sm" color="white" />}Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return { actions, element };
}
