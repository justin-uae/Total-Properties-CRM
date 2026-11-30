'use client';

import { BadgeCheck, Ban, Clock } from 'lucide-react';
import { ADVERTISING_ALLOWED, ADVERTISING_NOT_ALLOWED, companyInitials, companyTone } from '@/lib/property-management';

export type PmRecord = {
  id: string;
  module: string;
  title: string;
  status: string;
  data: Record<string, any>;
  createdAt: string;
  updatedAt: string;
};

export type PmPerms = { create: boolean; edit: boolean; delete: boolean };

/**
 * Light surface for Property Management pages. Deliberately not the global `.card`, whose
 * `dark:` border turns the outline near-black when the computer is in dark mode.
 */
export const PANEL = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_30px_-18px_rgba(15,23,42,0.18)]';

export function CompanyAvatar({ name, size = 'md' }: { name?: string; size?: 'xs' | 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-16 w-16 text-xl rounded-2xl' : size === 'xs' ? 'h-5 w-5 text-[8px] rounded-md !shadow-none' : 'h-11 w-11 text-sm rounded-xl';
  return (
    <div className={`flex shrink-0 items-center justify-center bg-gradient-to-br font-black tracking-tight text-white shadow-md ${box} ${companyTone(name)}`} aria-hidden="true">
      {companyInitials(name)}
    </div>
  );
}

export function AdvertisingBadge({ value, compact }: { value?: string; compact?: boolean }) {
  const size = compact ? 'gap-1 px-2 py-0.5 text-[11px]' : 'gap-1.5 px-2.5 py-1 text-xs';
  if (value === ADVERTISING_ALLOWED) {
    return (
      <span className={`inline-flex items-center rounded-full bg-emerald-50 font-semibold ${size} text-emerald-700 ring-1 ring-inset ring-emerald-200`}>
        <BadgeCheck className="h-3.5 w-3.5" />{compact ? 'Can advertise' : 'Allowed to advertise listings'}
      </span>
    );
  }
  if (value === ADVERTISING_NOT_ALLOWED) {
    return (
      <span className={`inline-flex items-center rounded-full bg-rose-50 font-semibold ${size} text-rose-700 ring-1 ring-inset ring-rose-200`}>
        <Ban className="h-3.5 w-3.5" />{compact ? 'Do not advertise' : 'Not allowed to advertise listings'}
      </span>
    );
  }
  return <span className={`inline-flex rounded-full bg-slate-100 font-semibold text-slate-500 ${size}`}>Advertising not set</span>;
}

export function StatusDot({ status }: { status: string }) {
  const active = status !== 'Inactive';
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${active ? 'text-emerald-600' : 'text-slate-400'}`}>
      <span className={`h-2 w-2 rounded-full ${active ? 'bg-emerald-500' : 'bg-slate-300'}`} />{status}
    </span>
  );
}

export function timeAgo(value?: string) {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hrs = Math.round(min / 60);
  if (hrs < 24) return `${hrs} hr${hrs === 1 ? '' : 's'} ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** "Updated 2 days ago by Karen" — uses the stamp the API writes for Property Management records. */
export function UpdatedStamp({ record, className = '' }: { record: PmRecord; className?: string }) {
  const when = record.data.updatedAtIso || record.updatedAt;
  const by = record.data.updatedByName;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs text-slate-400 ${className}`} title={new Date(when).toLocaleString('en-GB')}>
      <Clock className="h-3.5 w-3.5" />Updated {timeAgo(when)}{by ? <> by <span className="font-semibold text-slate-500">{by}</span></> : null}
    </span>
  );
}

/** Does the company offer units in this location / of this type? Empty filters always match. */
export function companyOffers(units: PmRecord[], companyId: string, area: string, type: string) {
  if (!area && !type) return true;
  return units.some((u) => u.data.companyId === companyId && (!area || String(u.data.area || '').trim() === area) && (!type || u.data.propertyType === type));
}

/** Company records with no location / type of their own cover everything the company offers. */
export function matchesScope(record: PmRecord, units: PmRecord[], area: string, type: string) {
  const own = String(record.data.area || '').trim();
  const ownType = record.data.propertyType;
  if (area && own && own !== area) return false;
  if (type && ownType && ownType !== type) return false;
  return companyOffers(units, record.data.companyId, own ? '' : area, ownType ? '' : type);
}

export function websiteHref(url?: string) {
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}
