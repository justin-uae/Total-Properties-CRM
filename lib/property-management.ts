/**
 * Property Management — shared constants. Dependency-free so it can be imported from
 * lib/modules.ts, lib/permissions.ts and client components alike.
 */

export const PM_DIRECTORY = 'pm-directory';
/** One record per unit (data.companyId links it to its management company). */
export const PM_PROPERTIES = 'pm-properties';
/** Availability lists (Excel / PDF / image files) received from a management company. */
export const PM_LISTS = 'pm-availability-lists';
/** Agreements, listings, floor plans, brochures and other files of a management company. */
export const PM_DOCUMENTS = 'pm-documents';
/** One record per company: required leasing documents, deposits, fees, payment terms, conditions. */
export const PM_REQUIREMENTS = 'pm-requirements';
/** Commission rates and referral fees agreed with a management company. */
export const PM_COMMISSIONS = 'pm-commissions';

/** Every Property Management module. Reception gets these (lib/permissions.ts). */
export const PM_MODULES = [PM_DIRECTORY, PM_PROPERTIES, PM_LISTS, PM_DOCUMENTS, PM_REQUIREMENTS, PM_COMMISSIONS];
/** Records that belong to a management company and go when it is deleted. */
export const PM_COMPANY_CHILDREN = [PM_PROPERTIES, PM_LISTS, PM_DOCUMENTS, PM_REQUIREMENTS, PM_COMMISSIONS];

export const PROPERTY_TYPES = ['Apartment', 'Studio', 'Penthouse', 'Duplex', 'Townhouse', 'Villa', 'Office', 'Retail / Showroom', 'Warehouse', 'Land', 'Other'];
export const UNIT_STATUSES = ['Available', 'Special Rate', 'Under Offer', 'Reserved', 'Booked', 'Rented', 'Not Available'];

/** Files accepted for availability lists: Excel / CSV, PDF and images. */
export const LIST_FILE_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp'
];
export const LIST_FILE_ACCEPT = '.xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png,.webp';

/** Documents also accept Word, which agreements are often sent in. */
export const DOC_FILE_TYPES = [
  ...LIST_FILE_TYPES,
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];
export const DOC_FILE_ACCEPT = `${LIST_FILE_ACCEPT},.doc,.docx`;

export const COMMISSION_KINDS = ['Commission', 'Referral Fee'];
export const COMMISSION_RATE_TYPES = ['Percent of annual rent', 'Fixed amount (AED)', 'Months of rent'];
export const COMMISSION_VAT = ['Plus VAT', 'VAT included', 'No VAT'];
export const COMMISSION_PAYERS = ['Management company', 'Landlord', 'Tenant', 'Our company'];

export const DOC_CATEGORIES = [
  'Management Agreements',
  'Property Listings',
  'Floor Plans',
  'Brochures',
  'Required Leasing Documents',
  'Security Deposits & Agency Fees',
  'Payment Terms & Leasing Conditions',
  'Other Documents'
];

export const ADVERTISING_ALLOWED = 'Allowed to advertise property listings';
export const ADVERTISING_NOT_ALLOWED = 'Not allowed to advertise property listings';
export const ADVERTISING_PERMISSIONS = [ADVERTISING_ALLOWED, ADVERTISING_NOT_ALLOWED];

export function isPmModule(slug: string) {
  return slug.startsWith('pm-');
}

export function companyInitials(name?: string) {
  const words = String(name || '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['LLC', 'L', 'C', 'THE', 'AND', 'OF', 'CO'].includes(w.toUpperCase()));
  return (words[0]?.[0] || '?').toUpperCase() + (words[1]?.[0] || '').toUpperCase();
}

const AVATAR_TONES = [
  'from-sky-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-violet-500 to-purple-600',
  'from-cyan-500 to-blue-600',
  'from-lime-500 to-green-600',
  'from-fuchsia-500 to-violet-600'
];

/** Stable gradient per company, so a company keeps its colour everywhere. */
export function companyTone(name?: string) {
  let hash = 0;
  for (const ch of String(name || '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}
