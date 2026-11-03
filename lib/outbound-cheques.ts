// Rules for Outbound Cheque Payments (cheques our company issues), shared by the
// module page, the records API, the daily cron and the report. Dependency-free so it
// can run in the browser too.
//
// Status lifecycle:
//   Issued -> Upcoming (cheque date within UPCOMING_DAYS) -> Due (cheque date reached)
//   These three move automatically with the date (on save and in the daily scan).
//   Cleared, Returned, Cancelled and Replaced are set by staff and never change on their own.

export const OUTBOUND_STATUSES = ['Issued', 'Upcoming', 'Due', 'Cleared', 'Returned', 'Cancelled', 'Replaced'];
export const OUTBOUND_OPEN = ['Issued', 'Upcoming', 'Due'];
/** Cheques that no longer count towards what we owe. */
export const OUTBOUND_VOID = ['Cancelled', 'Replaced'];
export const UPCOMING_DAYS = 20;
/** Reminder emails/notifications go out this many days before the cheque date. */
export const OUTBOUND_REMINDER_DAYS = [20, 5, 1];
export const reminderFlag = (days: number) => `reminder${days}dQueuedAt`;

export const PAYMENT_PURPOSES = [
  'Rent / Lease Payment',
  'Supplier / Vendor',
  'Utilities (DEWA / ADDC / Internet)',
  'Maintenance & Repairs',
  'Salaries & Staff',
  'Government & Licence Fees',
  'Security Deposit Refund',
  'Loan / Finance Instalment',
  'Other'
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in the UAE as YYYY-MM-DD. */
export function dubaiToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date());
}

/** Whole days from `fromIso` to `toIso` (negative when `toIso` is earlier). */
export function daysUntil(toIso: string, fromIso = dubaiToday()) {
  return Math.round((Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / DAY_MS);
}

/** The status a cheque should have today. Staff-set statuses are left alone. */
export function outboundAutoStatus(status: string, chequeDate: unknown, today = dubaiToday()) {
  if (!OUTBOUND_OPEN.includes(status) || !chequeDate || !/^\d{4}-\d{2}-\d{2}/.test(String(chequeDate))) return status;
  const days = daysUntil(String(chequeDate), today);
  if (days <= 0) return 'Due';
  if (days <= UPCOMING_DAYS) return 'Upcoming';
  return 'Issued';
}

/**
 * Which reminder to send today, if any: the closest stage that is due and not yet sent.
 * Earlier stages that were missed (e.g. the cheque was entered 3 days before its date)
 * are returned in `skip` so they are marked done instead of all firing at once.
 */
export function dueReminder(data: Record<string, any>, today = dubaiToday()) {
  if (!data.chequeDate) return null;
  const days = daysUntil(String(data.chequeDate), today);
  if (days < 0) return null;
  const due = OUTBOUND_REMINDER_DAYS.filter((d) => days <= d && !data[reminderFlag(d)]);
  if (!due.length) return null;
  const send = Math.min(...due);
  return { send, skip: due.filter((d) => d !== send), daysLeft: days };
}

export const OUTBOUND_STATUS_STYLE: Record<string, string> = {
  Issued: 'bg-slate-100 text-slate-700',
  Upcoming: 'bg-amber-50 text-amber-700',
  Due: 'bg-red-50 text-red-700',
  Cleared: 'bg-emerald-50 text-emerald-700',
  Returned: 'bg-rose-100 text-rose-800',
  Cancelled: 'bg-slate-100 text-slate-500',
  Replaced: 'bg-violet-50 text-violet-700'
};
