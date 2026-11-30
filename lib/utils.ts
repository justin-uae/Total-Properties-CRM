import crypto from 'crypto';
import { clsx, type ClassValue } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function currency(value: unknown, code = 'AED') {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-AE', { style: 'currency', currency: code }).format(num);
}

// e.g. "18 Dec Friday 2026" — a single shared formatter instance (formatToParts lets us pick a
// custom part order) reused across every call rather than constructed per-render.
const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', weekday: 'long', year: 'numeric' });

export function fmtDate(value?: string | Date | null) {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return String(value);
  const parts = dateFormatter.formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return `${part('day')} ${part('month')} ${part('weekday')} ${part('year')}`;
}

/** The list title shown for a record, derived from its data. */
export function recordTitle(module: string, data: any) {
  if (module === 'pm-properties') return [data.building, data.unitNo].filter(Boolean).join(' — ') || 'Unit';
  if (module === 'pm-commissions') return data.commissionTitle || 'Commission';
  if (module === 'pm-documents') return data.docTitle || 'Document';
  if (module === 'pm-requirements') return `Leasing requirements — ${data.companyName || 'company'}`;
  if (module === 'pm-availability-lists') return data.listTitle || 'Availability list';
  return data.fullName || data.companyName || data.clientName || data.beneficiaryName || data.visitorName || data.roomName || data.unitName || data.invoiceNumber || data.quoteNumber || data.contractNumber || data.ruleName || data.serviceName || `${module} record`;
}

/** "Last updated by" for modules that show it (Property Management): who saved the record last. */
export function stampUpdatedBy(data: Record<string, any>, user: { id: string; name: string }) {
  data.updatedById = user.id;
  data.updatedByName = user.name;
  data.updatedAtIso = new Date().toISOString();
}

export function publicToken(prefix = 'tbc') {
  return `${prefix}_${crypto.randomBytes(18).toString('hex')}`;
}

export function safeJson<T = Record<string, unknown>>(value: unknown): T {
  if (!value || typeof value !== 'object') return {} as T;
  return value as T;
}

export function ipFromHeaders(headers: Headers) {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip') || 'unknown';
}

export function normalisePhone(phone?: string) {
  return (phone || '').replace(/[^0-9+]/g, '');
}

/**
 * True once today is on/after (dateStr - daysBefore) — the single source of truth for when a
 * reminder is "due", shared by the expiry-scan cron (which queues it automatically) and the
 * admin UI (which uses it to decide whether to show a manual "Send Reminder" button).
 */
export function isReminderDue(dateStr?: string | null, daysBefore = 0) {
  if (!dateStr) return false;
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return false;
  target.setDate(target.getDate() - daysBefore);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today >= target;
}

/** Converts an ISO datetime string to the local `yyyy-MM-ddTHH:mm` value an <input type="datetime-local"> expects. */
export function toDatetimeLocal(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Converts an <input type="datetime-local"> value back to an ISO string. */
export function fromDatetimeLocal(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Splits a recipient field holding one or more addresses (separated by commas, semicolons or spaces) into a list. */
export function splitEmails(value?: string | null) {
  return String(value || '').split(/[\s,;]+/).filter(Boolean);
}

/** Returns the first entry of a recipient field that is not a valid email address, or '' when all are valid. */
export function invalidEmail(value?: string | null) {
  return splitEmails(value).find((email) => !EMAIL_RE.test(email)) || '';
}
