'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { currency } from '@/lib/utils';
import { daysUntil, dubaiToday, OUTBOUND_STATUS_STYLE, OUTBOUND_VOID, outboundAutoStatus, UPCOMING_DAYS } from '@/lib/outbound-cheques';

// Dashboard tiles + monthly calendar shown above the Outbound Cheque Payments list.
// Statuses are re-derived from the cheque date here, so the page is right even before
// the daily scan has updated the stored status.

type Row = { id: string; status: string; data: Record<string, any> };

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const compact = (n: number) => `AED ${new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)}`;

export function OutboundChequeOverview({ rows, onOpen }: { rows: Row[]; onOpen: (row: any) => void }) {
  const today = dubaiToday();
  const [month, setMonth] = useState(today.slice(0, 7));

  const cheques = useMemo(() => rows.map((r) => ({
    row: r,
    status: outboundAutoStatus(r.status, r.data.chequeDate, today),
    date: String(r.data.chequeDate || '').slice(0, 10),
    amount: Number(r.data.amount) || 0
  })), [rows, today]);

  const tile = (list: typeof cheques) => ({ count: list.length, amount: list.reduce((a, c) => a + c.amount, 0) });
  const live = cheques.filter((c) => !OUTBOUND_VOID.includes(c.status));
  const tiles = [
    { label: 'Total Issued', ...tile(live), hint: 'All cheques except cancelled / replaced', border: 'border-l-slate-300' },
    { label: 'Upcoming', ...tile(cheques.filter((c) => c.status === 'Upcoming')), hint: `Dated within the next ${UPCOMING_DAYS} days`, border: 'border-l-amber-500' },
    { label: 'Due', ...tile(cheques.filter((c) => c.status === 'Due')), hint: 'Cheque date reached, not yet cleared', border: 'border-l-red-500' },
    { label: 'Cleared', ...tile(cheques.filter((c) => c.status === 'Cleared')), hint: 'Paid out of our account', border: 'border-l-emerald-500' }
  ];
  const returned = tile(cheques.filter((c) => c.status === 'Returned'));

  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday-first grid
  const inMonth = live.filter((c) => c.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
  const byDay: Record<number, typeof inMonth> = {};
  for (const c of inMonth) (byDay[Number(c.date.slice(8, 10))] = byDay[Number(c.date.slice(8, 10))] || []).push(c);
  const monthLabel = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const shift = (delta: number) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  const monthTotal = tile(inMonth);
  const monthOpen = tile(inMonth.filter((c) => c.status !== 'Cleared'));

  const chip = (c: (typeof inMonth)[number]) => (
    <button
      key={c.row.id}
      type="button"
      onClick={() => onOpen(c.row)}
      title={`${c.row.data.beneficiaryName || ''} · ${currency(c.amount)} · ${c.status}${c.row.data.chequeNumber ? ` · #${c.row.data.chequeNumber}` : ''}`}
      className={`block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-semibold ${OUTBOUND_STATUS_STYLE[c.status] || 'bg-slate-100 text-slate-700'}`}
    >
      {compact(c.amount)} · {c.row.data.beneficiaryName || 'Cheque'}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className={`card border-l-4 p-4 ${t.border}`}>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t.label}</p>
            <p className="mt-1.5 text-2xl font-black tabular-nums text-slate-900">{currency(t.amount)}</p>
            <p className="mt-1 text-xs text-slate-500">{t.count} {t.count === 1 ? 'cheque' : 'cheques'} · {t.hint}</p>
          </div>
        ))}
      </div>
      {returned.count > 0 && (
        <p className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-800">
          {returned.count} returned {returned.count === 1 ? 'cheque' : 'cheques'} ({currency(returned.amount)}) need follow-up with the beneficiary.
        </p>
      )}

      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">Cheque Calendar — {monthLabel}</h2>
            <p className="text-xs text-slate-500">
              {monthTotal.count} {monthTotal.count === 1 ? 'cheque' : 'cheques'} · {currency(monthTotal.amount)}
              {monthOpen.count !== monthTotal.count ? ` · ${currency(monthOpen.amount)} still to clear` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => shift(-1)} className="btn-secondary px-2.5 py-1.5" aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" onClick={() => setMonth(today.slice(0, 7))} className="btn-secondary px-3 py-1.5 text-xs">Today</button>
            <button type="button" onClick={() => shift(1)} className="btn-secondary px-2.5 py-1.5" aria-label="Next month"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>

        {/* Month grid (tablet and up) */}
        <div className="mt-3 hidden grid-cols-7 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid">
          {WEEKDAYS.map((w) => <div key={w} className="bg-slate-50 px-2 py-1.5 text-center text-[11px] font-bold uppercase text-slate-500">{w}</div>)}
          {Array.from({ length: lead }).map((_, i) => <div key={`lead-${i}`} className="min-h-[86px] bg-slate-50/60" />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1;
            const iso = `${month}-${String(day).padStart(2, '0')}`;
            const list = byDay[day] || [];
            return (
              <div key={day} className={`min-h-[86px] space-y-1 bg-white p-1.5 ${iso === today ? 'ring-2 ring-inset ring-[rgb(var(--accent))]' : ''}`}>
                <p className={`text-xs font-semibold ${iso === today ? 'text-[rgb(var(--accent))]' : 'text-slate-500'}`}>{day}</p>
                {list.slice(0, 3).map(chip)}
                {list.length > 3 && <p className="px-1 text-[11px] font-medium text-slate-500">+{list.length - 3} more</p>}
              </div>
            );
          })}
        </div>

        {/* Agenda list (phones) */}
        <div className="mt-3 space-y-2 sm:hidden">
          {inMonth.length === 0 && <p className="text-sm text-slate-500">No cheques dated this month.</p>}
          {inMonth.map((c) => (
            <button key={c.row.id} type="button" onClick={() => onOpen(c.row)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 text-left">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{c.row.data.beneficiaryName || 'Cheque'}</span>
                <span className="text-xs text-slate-500">
                  {new Date(`${c.date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}
                  {c.status === 'Upcoming' || c.status === 'Due' ? ` · ${daysUntil(c.date, today) <= 0 ? 'due' : `in ${daysUntil(c.date, today)} days`}` : ''}
                </span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-bold tabular-nums">{currency(c.amount)}</span>
                <span className={`status-pill mt-0.5 ${OUTBOUND_STATUS_STYLE[c.status] || ''}`}>{c.status}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
