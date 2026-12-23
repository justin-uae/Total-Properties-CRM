import {
  LayoutDashboard,
  Users,
  UserPlus,
  Building2,
  CalendarDays,
  FileText,
  Receipt,
  CreditCard,
  Wrench,
  FolderOpen,
  ClipboardSignature,
  PackagePlus,
  DoorOpen,
  ShieldCheck,
  Mail,
  KeyRound,
  UserCheck,
  RefreshCcw,
  BellRing,
  Map,
  BriefcaseBusiness,
  Settings,
  Banknote,
  BarChart3,
  Building,
  FileBarChart,
  Wallet,
  Landmark,
  Inbox,
  Megaphone,
  BookUser,
  Network
} from 'lucide-react';
import { ADVERTISING_PERMISSIONS, COMMISSION_KINDS, COMMISSION_PAYERS, COMMISSION_RATE_TYPES, COMMISSION_VAT, DOC_CATEGORIES, DOC_FILE_TYPES, LIST_FILE_TYPES, PROPERTY_TYPES, UNIT_STATUSES } from '@/lib/property-management';
import { OUTBOUND_STATUSES, PAYMENT_PURPOSES } from '@/lib/outbound-cheques';

export type FieldType = 'text' | 'email' | 'tel' | 'number' | 'money' | 'textarea' | 'select' | 'date' | 'time' | 'datetime' | 'checkbox' | 'checkbox-group' | 'file' | 'file-multi' | 'password';

export type ModuleField = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  /** Module slug to pull live options from, instead of a static options array. */
  optionsSource?: string;
  /** If set, options use record.data[optionsValueField] as both value and label (a string, e.g. company name) instead of record.id/record.title. */
  optionsValueField?: string;
  /** When this field's value changes, copy the matching record's data[sourceDataField] into form[targetField] (e.g. auto-fill email from the selected company). */
  autofill?: { targetField: string; sourceDataField: string };
  /** Hide this field while the named field has (or lacks) a value. */
  hideWhen?: { field: string; notEmpty?: boolean };
  /** Only show this field when the named field's value equals the given value. */
  showWhen?: { field: string; equals: string };
  /** For type 'checkbox-group': several independent checkboxes rendered inline on one row, each storing its own boolean under form[name]. */
  groupFields?: { name: string; label: string }[];
  /** For type 'file'/'file-multi': restricts the accepted MIME types (client input + server-side upload validation). Defaults to PDF/JPG/PNG/WebP/GIF. */
  accept?: string[];
  /** For type 'file'/'file-multi': also offer a "Scan from scanner" button (components/ScanButton.tsx). */
  scan?: boolean;
  placeholder?: string;
  colSpan?: 1 | 2;
  /** Forces this field to start a fresh row (left column) in the 2-column form grid, regardless of how many fields precede it — use to keep a pair of colSpan:1 fields (e.g. two side-by-side attachments) reliably aligned instead of depending on field-count parity. */
  newRow?: boolean;
};

export type ModuleConfig = {
  slug: string;
  title: string;
  singular: string;
  group: 'Dashboard' | 'Communication' | 'Property Management' | 'Sales' | 'Operations' | 'Spaces' | 'Clients' | 'Finance' | 'Reports / Accounting' | 'Admin';
  description: string;
  icon: any;
  defaultStatus?: string;
  statuses: string[];
  fields: ModuleField[];
  tableFields: string[];
  systemOnly?: boolean;
  // Kept for existing records and deep links, but not listed in the sidebar.
  navHidden?: boolean;
};

export const serviceTypes = ['Virtual Office', 'Co Working Office', 'Private Office', 'Meeting Room'];
/** Business centre buildings a tenant can be registered at — also the location filter for Tenant Bulletins. */
export const BUSINESS_CENTRES = ['Khalidiyah Towers', 'Al Ain Tower'];
export const vatStatuses = ['VAT Registered', 'Non VAT Registered'];
export const leadSources = ['Website', 'Total Property Website', 'OfficeBroker Website', 'OfficeRental Website', 'Telephone', 'WhatsApp', 'Walk-in', 'Google Ads', 'SEO', 'Referral', 'Instagram', 'Facebook', 'Agent/Broker', 'Existing Customer'];
export const themes = [
  { id: 'modern-blue', name: 'Modern Blue' },
  { id: 'purple-elegance', name: 'Purple Elegance' },
  { id: 'green-fresh', name: 'Green Fresh' },
  { id: 'warm-sunset', name: 'Warm Sunset' },
  { id: 'dark-mode', name: 'Dark Mode' },
  { id: 'minimal-clean', name: 'Minimal Clean' }
];

export const modules: ModuleConfig[] = [
  {
    slug: 'dashboard',
    title: 'Dashboard',
    singular: 'Dashboard',
    group: 'Dashboard',
    description: 'Role based overview of leads, finance, operations and tasks.',
    icon: LayoutDashboard,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  // Communication — Master Admin only (no role is granted them in lib/permissions.ts).
  {
    slug: 'email-center',
    title: 'Email Center',
    singular: 'Email',
    group: 'Communication',
    description: 'The company mailbox inside the CRM: inbox, sent items, drafts, replies, forwards and attachments.',
    icon: Inbox,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'tenant-bulletin',
    title: 'Tenant Bulletin',
    singular: 'Bulletin',
    group: 'Communication',
    description: 'Send announcements, maintenance notices and business centre updates to active tenants — all locations or one building, everyone or selected tenants.',
    icon: Megaphone,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  // Property Management — management companies we source listings from. Master Admin and Reception
  // (lib/permissions.ts). Custom pages: components/property/*.
  {
    slug: 'pm-directory',
    title: 'Management Directory',
    singular: 'Management Company',
    group: 'Property Management',
    description: 'Property management companies, their contacts and whether we may advertise their listings.',
    icon: BookUser,
    defaultStatus: 'Active',
    statuses: ['Active', 'Inactive'],
    tableFields: ['contactPerson', 'telephone', 'email', 'advertisingPermission'],
    fields: [
      { name: 'companyName', label: 'Management Company Name', type: 'text', required: true, colSpan: 2 },
      { name: 'contactPerson', label: 'Contact Person', type: 'text', required: true },
      { name: 'contactRole', label: 'Position / Role', type: 'text' },
      { name: 'telephone', label: 'Contact Number', type: 'tel', required: true },
      { name: 'email', label: 'Email Address', type: 'email' },
      { name: 'website', label: 'Website', type: 'text', placeholder: 'https://' },
      { name: 'advertisingPermission', label: 'Advertising Permission', type: 'select', options: ADVERTISING_PERMISSIONS, required: true },
      { name: 'officeAddress', label: 'Office Address', type: 'textarea', colSpan: 2 },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'pm-properties',
    title: 'Property Availability',
    singular: 'Unit',
    group: 'Property Management',
    description: 'Units available through management companies, as a tree: company, project, building and unit.',
    icon: Network,
    defaultStatus: 'Available',
    statuses: UNIT_STATUSES,
    tableFields: ['companyName', 'project', 'building', 'unitNo', 'propertyType', 'rent'],
    fields: [
      { name: 'companyId', label: 'Management Company', type: 'select', optionsSource: 'pm-directory', required: true },
      { name: 'project', label: 'Project / Community', type: 'text', required: true, placeholder: 'e.g. United Square' },
      { name: 'area', label: 'Area / Location', type: 'text', required: true, placeholder: 'e.g. Khalidiya' },
      { name: 'building', label: 'Building', type: 'text', required: true, placeholder: 'e.g. United Square Oasis Tower' },
      { name: 'unitNo', label: 'Unit No.', type: 'text', required: true },
      { name: 'propertyType', label: 'Property Type', type: 'select', options: PROPERTY_TYPES, required: true },
      { name: 'description', label: 'Description', type: 'text', placeholder: 'e.g. 3 bedrooms, C-3-Duplex' },
      { name: 'rent', label: 'Rent Value (AED / year)', type: 'money' },
      { name: 'sqm', label: 'Size (SQM)', type: 'number' },
      { name: 'parking', label: 'No. of Parking', type: 'number' },
      { name: 'securityDeposit', label: 'Security Deposit', type: 'text', placeholder: 'e.g. 5,000 or 5% of rent' },
      { name: 'charges', label: 'Charges / Additional Information', type: 'textarea', placeholder: 'e.g. Chiller AED 3,000 / year, admin fee AED 1,000' },
      { name: 'facilities', label: 'Facilities', type: 'text', placeholder: 'e.g. Pool, Gym & Sauna' },
      { name: 'statusNote', label: 'Status Note', type: 'text', placeholder: 'e.g. SD paid' },
      { name: 'notes', label: 'Notes', type: 'textarea' }
    ]
  },
  {
    slug: 'pm-availability-lists',
    title: 'Availability Lists',
    singular: 'Availability List',
    group: 'Property Management',
    description: 'Availability lists received from management companies.',
    icon: FileText,
    defaultStatus: 'Current',
    statuses: ['Current', 'Archived'],
    tableFields: ['companyName', 'receivedDate'],
    navHidden: true,
    fields: [
      { name: 'companyId', label: 'Management Company', type: 'select', optionsSource: 'pm-directory', required: true },
      { name: 'listTitle', label: 'List Title', type: 'text', required: true },
      { name: 'receivedDate', label: 'Received On', type: 'date' },
      { name: 'files', label: 'Files', type: 'file-multi', accept: LIST_FILE_TYPES },
      { name: 'notes', label: 'Notes', type: 'textarea' }
    ]
  },
  {
    slug: 'pm-documents',
    title: 'Documents & Requirements',
    singular: 'Document',
    group: 'Property Management',
    description: 'Agreements, listings, floor plans, brochures and leasing requirements of management companies.',
    icon: FolderOpen,
    defaultStatus: 'Current',
    statuses: ['Current', 'Archived'],
    tableFields: ['companyName', 'category', 'area', 'propertyType'],
    fields: [
      { name: 'companyId', label: 'Management Company', type: 'select', optionsSource: 'pm-directory', required: true },
      { name: 'category', label: 'Category', type: 'select', options: DOC_CATEGORIES, required: true },
      { name: 'docTitle', label: 'Document Title', type: 'text', required: true },
      { name: 'area', label: 'Area / Location', type: 'text' },
      { name: 'propertyType', label: 'Property Type', type: 'select', options: PROPERTY_TYPES },
      { name: 'expiryDate', label: 'Expiry Date', type: 'date' },
      { name: 'files', label: 'Files', type: 'file-multi', accept: DOC_FILE_TYPES },
      { name: 'notes', label: 'Notes', type: 'textarea' }
    ]
  },
  {
    slug: 'pm-requirements',
    title: 'Leasing Requirements',
    singular: 'Leasing Requirements',
    group: 'Property Management',
    description: 'Required leasing documents, deposits, fees, payment terms and conditions per management company.',
    icon: FileText,
    defaultStatus: 'Current',
    statuses: ['Current'],
    tableFields: ['companyName', 'securityDeposit', 'agencyFee'],
    navHidden: true,
    fields: [
      { name: 'companyId', label: 'Management Company', type: 'select', optionsSource: 'pm-directory', required: true },
      { name: 'securityDeposit', label: 'Security Deposit', type: 'text' },
      { name: 'agencyFee', label: 'Agency Fee', type: 'text' },
      { name: 'otherFees', label: 'Other Fees', type: 'text' },
      { name: 'minimumTerm', label: 'Minimum Lease Term', type: 'text' },
      { name: 'noticePeriod', label: 'Notice Period', type: 'text' },
      { name: 'paymentTerms', label: 'Payment Terms', type: 'textarea' },
      { name: 'leasingConditions', label: 'Leasing Conditions', type: 'textarea' }
    ]
  },
  {
    slug: 'pm-commissions',
    title: 'Commission Structure',
    singular: 'Commission',
    group: 'Property Management',
    description: 'Commission rates, referral fees, agreements and payment terms per management company.',
    icon: Banknote,
    defaultStatus: 'Active',
    statuses: ['Active', 'Inactive'],
    tableFields: ['companyName', 'kind', 'rateType', 'rate'],
    fields: [
      { name: 'companyId', label: 'Management Company', type: 'select', optionsSource: 'pm-directory', required: true },
      { name: 'kind', label: 'Kind', type: 'select', options: COMMISSION_KINDS, required: true },
      { name: 'commissionTitle', label: 'Title', type: 'text', required: true },
      { name: 'rateType', label: 'Rate Type', type: 'select', options: COMMISSION_RATE_TYPES, required: true },
      { name: 'rate', label: 'Rate', type: 'number', required: true },
      { name: 'minimum', label: 'Minimum (AED)', type: 'money' },
      { name: 'vat', label: 'VAT', type: 'select', options: COMMISSION_VAT },
      { name: 'paidBy', label: 'Paid By', type: 'select', options: COMMISSION_PAYERS },
      { name: 'area', label: 'Area / Location', type: 'text' },
      { name: 'propertyType', label: 'Property Type', type: 'select', options: PROPERTY_TYPES },
      { name: 'paymentDue', label: 'When It Is Paid', type: 'text' },
      { name: 'paymentTerms', label: 'Payment Terms', type: 'textarea' },
      { name: 'startDate', label: 'Agreement Start', type: 'date' },
      { name: 'expiryDate', label: 'Agreement End', type: 'date' },
      { name: 'files', label: 'Agreements', type: 'file-multi', accept: DOC_FILE_TYPES },
      { name: 'notes', label: 'Notes', type: 'textarea' }
    ]
  },
  {
    slug: 'web-form-leads',
    title: 'Web Form Leads',
    singular: 'Web Form Lead',
    group: 'Sales',
    description: 'Contact / enquiry form submissions from totalproperty.ae, officebroker.ae and officerental.ae.',
    icon: UserPlus,
    defaultStatus: 'Contacted',
    statuses: ['New', 'Contacted', 'Quoted', 'Arrange for viewing', 'Closed'],
    tableFields: ['telephone', 'email', 'enquiry', 'source', 'status'],
    fields: [
      { name: 'fullName', label: 'Full Name', type: 'text', required: true },
      { name: 'companyName', label: 'Company Name', type: 'text' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'telephone', label: 'Telephone', type: 'tel', required: true },
      { name: 'serviceType', label: 'Service Type', type: 'select', options: serviceTypes },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'source', label: 'Source', type: 'select', options: leadSources },
      { name: 'enquiry', label: 'Enquiry', type: 'textarea', colSpan: 2 },
      { name: 'remarks', label: 'Remarks', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'leads',
    title: 'Leads',
    singular: 'Lead',
    group: 'Sales',
    navHidden: true,
    description: 'All telephone, WhatsApp, walk-in and converted website enquiries.',
    icon: Users,
    defaultStatus: 'New',
    statuses: ['New', 'Contacted', 'Viewing Booked', 'Quotation Sent', 'Negotiation', 'Won', 'Lost', 'Transferred to Quotation'],
    tableFields: ['telephone', 'serviceType', 'source', 'nextFollowUp', 'status'],
    fields: [
      { name: 'fullName', label: 'Full Name', type: 'text', required: true },
      { name: 'companyName', label: 'Company Name', type: 'text' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'telephone', label: 'Telephone', type: 'tel', required: true },
      { name: 'serviceType', label: 'Service Type', type: 'select', options: serviceTypes, required: true },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'source', label: 'Lead Source', type: 'select', options: leadSources },
      { name: 'budget', label: 'Budget', type: 'money' },
      { name: 'moveInDate', label: 'Move-in Date', type: 'date' },
      { name: 'nextFollowUp', label: 'Next Follow-up', type: 'date' },
      { name: 'lostReason', label: 'Lost Reason', type: 'select', options: ['Price too high', 'Location not suitable', 'No availability', 'Chose competitor', 'No response', 'Looking later', 'Wrong enquiry', 'Duplicate enquiry'] },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'quotations',
    title: 'Quotations',
    singular: 'Quotation',
    group: 'Sales',
    description: 'Create proposals with public acceptance links and follow-up tracking.',
    icon: ClipboardSignature,
    defaultStatus: 'Draft',
    statuses: ['Draft', 'Sent', 'Viewed', 'Accepted', 'Rejected', 'Expired'],
    tableFields: ['quoteNumber', 'serviceType', 'amount', 'validUntil', 'status'],
    fields: [
      { name: 'quoteNumber', label: 'Quote Number', type: 'text', required: true },
      { name: 'clientName', label: 'Client / Company', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName', required: true },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'serviceType', label: 'Service Type', type: 'select', options: serviceTypes },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'validUntil', label: 'Valid Until', type: 'date' },
      { name: 'description', label: 'Proposal Details', type: 'textarea', colSpan: 2 },
      { name: 'attachment', label: 'Attachment (PDF / Image)', type: 'file', colSpan: 2, scan: true }
    ]
  },
  {
    slug: 'viewings',
    title: 'Viewings',
    singular: 'Viewing',
    group: 'Sales',
    description: 'Viewing appointments for offices, coworking and meeting rooms.',
    icon: CalendarDays,
    defaultStatus: 'Booked',
    statuses: ['Booked', 'Completed', 'No Show', 'Cancelled', 'Followed Up'],
    tableFields: ['clientName', 'serviceType', 'location', 'viewingDate', 'status'],
    fields: [
      { name: 'clientName', label: 'Client Name', type: 'text', required: true },
      { name: 'telephone', label: 'Telephone', type: 'tel' },
      { name: 'serviceType', label: 'Service Type', type: 'select', options: serviceTypes },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'viewingDate', label: 'Viewing Date', type: 'date', required: true },
      { name: 'viewingTime', label: 'Viewing Time', type: 'time', required: true },
      { name: 'staffMember', label: 'Staff Member', type: 'text' },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'reception-dashboard',
    title: 'Reception Dashboard',
    singular: 'Reception Dashboard',
    group: 'Operations',
    description: 'Daily reception view: visitors, mail, meeting rooms, maintenance and tasks.',
    icon: UserCheck,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'visitors',
    title: 'Visitors',
    singular: 'Visitor',
    group: 'Operations',
    description: 'Visitor check-in/check-out, host and badge tracking.',
    icon: UserCheck,
    defaultStatus: 'Checked In',
    statuses: ['Expected', 'Checked In', 'Checked Out', 'Cancelled'],
    tableFields: ['visitorName', 'company', 'hostName', 'purpose', 'checkInAt', 'status'],
    fields: [
      { name: 'visitorName', label: 'Visitor Name', type: 'text', required: true },
      { name: 'company', label: 'Visitor Company', type: 'text' },
      { name: 'hostName', label: 'Host / Tenant', type: 'text', required: true },
      { name: 'purpose', label: 'Purpose', type: 'text' },
      { name: 'idReference', label: 'ID / Passport Reference', type: 'text' },
      { name: 'officeNumber', label: 'Office Number', type: 'text' },
      { name: 'visitDate', label: 'Date', type: 'date' },
      { name: 'checkInAt', label: 'Check-in Time', type: 'time' },
      { name: 'checkOutAt', label: 'Check-out Time', type: 'time' },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'mail-parcels',
    title: 'Mail & Parcels',
    singular: 'Mail / Parcel',
    group: 'Operations',
    description: 'Mail handling for virtual office and office tenants.',
    icon: Mail,
    defaultStatus: 'Received',
    statuses: ['Received', 'Client Notified', 'Collected', 'Forwarded', 'Returned', 'Archived'],
    tableFields: ['clientName', 'itemType', 'sender', 'trackingNumber', 'receivedAt', 'status'],
    fields: [
      { name: 'clientName', label: 'Tenant / Company', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName', required: true },
      { name: 'itemType', label: 'Item Type', type: 'select', options: ['Letter', 'Parcel', 'Courier', 'Document', 'Cheque'] },
      { name: 'sender', label: 'Sender', type: 'text' },
      { name: 'trackingNumber', label: 'Tracking Number', type: 'text' },
      { name: 'receivedAt', label: 'Received At', type: 'datetime' },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'access-cards-keys',
    title: 'Access Cards & Keys',
    singular: 'Access Item',
    group: 'Operations',
    description: 'Track office keys, access cards, parking passes and deposits.',
    icon: KeyRound,
    defaultStatus: 'Issued',
    statuses: ['Issued', 'Due Return', 'Returned', 'Lost', 'Charged'],
    tableFields: ['clientName', 'itemType', 'identifier', 'issuedAt', 'numberOfItems', 'status'],
    fields: [
      { name: 'clientName', label: 'Tenant / Company', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName', required: true },
      { name: 'itemType', label: 'Item Type', type: 'select', options: ['Access Card', 'Office Key', 'Parking Card', 'Building Pass'] },
      { name: 'identifier', label: 'Card / Key Number', type: 'text', required: true },
      { name: 'numberOfItems', label: 'Number of Items', type: 'number' },
      { name: 'issuedAt', label: 'Issued At', type: 'date' },
      { name: 'returnedAt', label: 'Returned At', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'maintenance',
    title: 'Maintenance Tickets',
    singular: 'Maintenance Ticket',
    group: 'Operations',
    description: 'Tenant and staff support tickets with priority and assignment.',
    icon: Wrench,
    defaultStatus: 'Open',
    statuses: ['Open', 'In Progress', 'Waiting Tenant', 'Completed', 'Closed'],
    tableFields: ['ticketNumber', 'clientName', 'category', 'reportedAt', 'status'],
    fields: [
      { name: 'clientName', label: 'Tenant / Company', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName' },
      { name: 'category', label: 'Category', type: 'select', options: ['AC', 'Maintenance', 'Electricity', 'Other'] },
      { name: 'issue', label: 'Details', type: 'textarea', colSpan: 2 },
      { name: 'resolution', label: 'Attach Photos', type: 'file-multi', colSpan: 2 }
    ]
  },
  {
    slug: 'services-offices',
    title: 'Services & Offices',
    singular: 'Service / Office',
    group: 'Spaces',
    description: 'Virtual offices, co-working offices, private offices and office images.',
    icon: Building2,
    defaultStatus: 'Available',
    statuses: ['Available', 'Reserved', 'Occupied', 'Maintenance', 'Inactive'],
    tableFields: ['serviceType', 'unitName', 'location', 'capacity', 'monthlyRate', 'status'],
    fields: [
      { name: 'serviceType', label: 'Service Type', type: 'select', options: serviceTypes, required: true },
      { name: 'unitName', label: 'Unit / Package Name', type: 'text', required: true },
      { name: 'location', label: 'Address Location', type: 'text', required: true },
      { name: 'floor', label: 'Floor / Zone', type: 'text' },
      { name: 'capacity', label: 'Capacity', type: 'number' },
      { name: 'sizeSqFt', label: 'Size Sq Ft', type: 'number' },
      { name: 'monthlyRate', label: 'Monthly Rate', type: 'money' },
      { name: 'hourlyRate', label: 'Hourly Rate', type: 'money' },
      { name: 'availableFrom', label: 'Available From', type: 'date' },
      { name: 'photo', label: 'Private Office Photo', type: 'file' },
      { name: 'description', label: 'Description', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'meeting-rooms',
    title: 'Meeting Rooms',
    singular: 'Meeting Room',
    group: 'Spaces',
    description: 'Meeting room products with location, capacity and hourly pricing.',
    icon: BriefcaseBusiness,
    defaultStatus: 'Available',
    statuses: ['Available', 'Maintenance', 'Inactive'],
    tableFields: ['roomName', 'location', 'capacity', 'hourlyRate', 'status'],
    fields: [
      { name: 'roomName', label: 'Room Name', type: 'text', required: true },
      { name: 'roomCode', label: 'Room Code', type: 'text' },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'capacity', label: 'Maximum People', type: 'number', required: true },
      { name: 'hourlyRate', label: 'Hourly Rate', type: 'money', required: true },
      { name: 'amenities', label: 'Amenities', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'meeting-room-bookings',
    title: 'Meeting Room Bookings',
    singular: 'Meeting Room Booking',
    group: 'Spaces',
    description: 'Hourly bookings with clash checking, people count and invoice links.',
    icon: CalendarDays,
    defaultStatus: 'Requested',
    statuses: ['Requested', 'Confirmed', 'Paid', 'Completed', 'Cancelled'],
    tableFields: ['bookingType', 'customerName', 'roomName', 'bookingDate', 'startTime', 'endTime', 'totalCharge', 'status'],
    fields: [
      { name: 'bookingType', label: 'Booking Type', type: 'select', options: ['Tenant', 'Public'] },
      { name: 'customerName', label: 'Customer Name', type: 'text', required: true },
      { name: 'telephone', label: 'Telephone', type: 'tel' },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'roomName', label: 'Room Name', type: 'text', required: true },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'bookingDate', label: 'Booking Date', type: 'date', required: true },
      { name: 'startTime', label: 'Start Time', type: 'time', required: true },
      { name: 'endTime', label: 'End Time', type: 'time', required: true },
      { name: 'numberOfPeople', label: 'Number of People', type: 'number' },
      { name: 'hourlyRate', label: 'Hourly Rate', type: 'money' },
      { name: 'totalCharge', label: 'Total Charge', type: 'money' },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'calendar',
    title: 'Calendar',
    singular: 'Calendar Event',
    group: 'Spaces',
    description: 'Viewings, meeting room bookings, renewals and reminders in one calendar.',
    icon: CalendarDays,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'floor-plan',
    title: 'Floor Plan',
    singular: 'Floor Plan',
    group: 'Spaces',
    description: 'Visual unit map showing available, occupied, expiring and maintenance spaces.',
    icon: Map,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'clients',
    title: 'Clients / Tenants',
    singular: 'Client',
    group: 'Clients',
    description: 'Tenant profiles, company details, timeline and linked records.',
    icon: Users,
    defaultStatus: 'Active',
    statuses: ['Prospect', 'Active', 'On Hold', 'Leaving', 'Former'],
    tableFields: ['contactName', 'telephone', 'email', 'businessCentre', 'status'],
    fields: [
      { name: 'companyName', label: 'Company Name', type: 'text', required: true },
      { name: 'contactName', label: 'Contact Name', type: 'text', required: true },
      { name: 'businessCentre', label: 'Business Centre Location', type: 'select', options: BUSINESS_CENTRES, required: true },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'telephone', label: 'Telephone', type: 'tel' },
      { name: 'tradeLicenseNumber', label: 'Trade Licence Number', type: 'text' },
      { name: 'serviceType', label: 'Service Type', type: 'select', options: serviceTypes },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'vatRegistered', label: 'VAT Registration', type: 'select', options: vatStatuses },
      { name: 'trnNumber', label: 'Customer TRN (15-digit)', type: 'text', placeholder: 'Enter your customer\'s 15-digit TRN', showWhen: { field: 'vatRegistered', equals: 'VAT Registered' } },
      { name: 'address', label: 'Address', type: 'textarea', colSpan: 2 },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'contracts',
    title: 'Contracts',
    singular: 'Contract',
    group: 'Clients',
    description: 'Contract dates, renewal reminders, e-signature status and expiry alerts.',
    icon: FileText,
    defaultStatus: 'Draft',
    statuses: ['Draft', 'Sent', 'Signed By Client', 'Signed By Company', 'Active', 'Renewed', 'Expired', 'Cancelled'],
    tableFields: ['contractNumber', 'startDate', 'endDate', 'status'],
    fields: [
      { name: 'clientName', label: 'Client / Company', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName', required: true, autofill: { targetField: 'email', sourceDataField: 'email' } },
      { name: 'email', label: 'Recipient Email', type: 'email' },
      { name: 'serviceType', label: 'Service Type', type: 'select', options: serviceTypes },
      { name: 'location', label: 'Location', type: 'text' },
      { name: 'startDate', label: 'Start Date', type: 'date', required: true },
      { name: 'endDate', label: 'End Date', type: 'date', required: true },
      { name: 'renewalReminderAt', label: 'Renewal Reminder', type: 'date' },
      { name: 'expiryReminderAt', label: 'Expiry Reminder', type: 'date' },
      { name: 'monthlyRent', label: 'Monthly Rent', type: 'money' },
      { name: 'depositAmount', label: 'Deposit Amount', type: 'money' },
      { name: 'contractDocument', label: 'Contract Document (to send)', type: 'file', colSpan: 2, accept: ['application/pdf'], scan: true },
      { name: 'signedDocument', label: 'Signed Contract (uploaded or e-signed by tenant)', type: 'file', colSpan: 2, scan: true },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'documents',
    title: 'Documents',
    singular: 'Document',
    group: 'Clients',
    description: 'Private client documents with expiry tracking and secure download.',
    icon: FolderOpen,
    defaultStatus: 'Valid',
    statuses: ['Valid', 'Expiring Soon', 'Expired', 'Missing', 'Archived'],
    tableFields: ['clientName', 'documentType', 'expiryDate', 'status'],
    fields: [
      { name: 'clientName', label: 'Client / Company', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName', required: true },
      { name: 'documentType', label: 'Document Type', type: 'select', options: ['Trade Licence', 'Passport', 'Emirates ID', 'Contract', 'Lease Agreement', 'Tenancy Contract', 'Payment Receipt', 'Other'] },
      { name: 'documentNumber', label: 'Document Number', type: 'text' },
      { name: 'expiryDate', label: 'Expiry Date', type: 'date' },
      { name: 'file', label: 'Upload Documents', type: 'file-multi', scan: true },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'deposits',
    title: 'Deposits',
    singular: 'Deposit',
    group: 'Clients',
    description: 'Track deposits, deductions and refunds.',
    icon: CreditCard,
    defaultStatus: 'Held',
    statuses: ['Requested', 'Paid', 'Held', 'Partially Refunded', 'Refunded', 'Deducted'],
    tableFields: ['clientName', 'amount', 'paidDate', 'refundDueDate', 'status'],
    fields: [
      { name: 'clientName', label: 'Client / Company', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName', required: true },
      { name: 'amount', label: 'Deposit Amount', type: 'money', required: true },
      { name: 'paidDate', label: 'Paid Date', type: 'date' },
      { name: 'deductionAmount', label: 'Deduction Amount', type: 'money' },
      { name: 'refundAmount', label: 'Refund Amount', type: 'money' },
      { name: 'refundDueDate', label: 'Refund Due Date', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'cheques',
    title: 'Cheques',
    singular: 'Cheque',
    group: 'Clients',
    description: 'Post-dated cheque tracking with deposit status, attachments, automated deposit reminders and tenant deferral/hold requests.',
    icon: Banknote,
    defaultStatus: 'Received',
    statuses: ['Received', 'Cheque Deferred/Hold', 'Deposited', 'Paid By Bank Transfer', 'Paid By Cash', 'Returned'],
    tableFields: ['chequeNumber', 'amount', 'chequeDate', 'deferralStatus', 'status'],
    fields: [
      { name: 'clientName', label: 'Company Name', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName', required: true, autofill: { targetField: 'email', sourceDataField: 'email' } },
      { name: 'email', label: 'Recipient Email (for deposit reminder)', type: 'email' },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'chequeDate', label: 'Date of the Cheque', type: 'date', required: true },
      { name: 'receivedDate', label: 'Date the Cheque Was Received', type: 'date', required: true },
      { name: 'handedOverBy', label: 'Handed Over By', type: 'text', required: true },
      { name: 'handedOverByMobile', label: 'Mobile Number of Person Handing Over Cheque', type: 'tel' },
      { name: 'chequeNumber', label: 'Cheque Number', type: 'text', required: true },
      { name: 'bankName', label: 'Bank Name (on Cheque)', type: 'text', required: true },
      { name: 'chequeAccountName', label: 'Cheque Account Name', type: 'text' },
      { name: 'chequeReceipt', label: 'Cheque Receipt', type: 'file', newRow: true, scan: true },
      { name: 'scannedCheque', label: 'Scanned Cheque', type: 'file', scan: true },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'move-outs',
    title: 'Move-Outs',
    singular: 'Move-Out',
    group: 'Clients',
    description: 'Exit process for final invoice, inspection, keys and deposit return.',
    icon: DoorOpen,
    defaultStatus: 'Notice Received',
    statuses: ['Notice Received', 'Inspection Due', 'Final Invoice Due', 'Keys Due', 'Deposit Review', 'Completed', 'Cancelled'],
    tableFields: ['clientName', 'officeUnit', 'moveOutDate', 'finalInvoiceStatus', 'status'],
    fields: [
      { name: 'clientName', label: 'Client / Company', type: 'select', optionsSource: 'clients', optionsValueField: 'companyName', required: true },
      { name: 'officeUnit', label: 'Office Unit', type: 'text' },
      { name: 'moveOutDate', label: 'Move-Out Date', type: 'date' },
      { name: 'inspectionDate', label: 'Inspection Date', type: 'date' },
      { name: 'numberOfKeysReturned', label: 'Number of Keys Returned', type: 'select', options: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] },
      {
        name: 'moveOutChecklist',
        label: 'Checklist',
        type: 'checkbox-group',
        colSpan: 2,
        groupFields: [
          { name: 'keysReturned', label: 'Keys Returned' },
          { name: 'tawtheeqClosed', label: 'Tawtheeq Closed' },
          { name: 'goodConditionOffice', label: 'Good Conditioned Office' }
        ]
      },
      { name: 'finalInvoiceStatus', label: 'Final Invoice Status', type: 'select', options: ['Not Created', 'Created', 'Paid', 'Disputed'] },
      { name: 'depositRefundStatus', label: 'Deposit Refund Status', type: 'select', options: ['Pending', 'Approved', 'Paid', 'Deducted'] },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'invoices',
    title: 'Invoices',
    singular: 'Invoice',
    group: 'Finance',
    description: 'Invoice links, view tracking, Stripe payments and email sending.',
    icon: Receipt,
    defaultStatus: 'Draft',
    statuses: ['Draft', 'Sent', 'Viewed', 'Part Paid', 'Paid', 'Overdue', 'Cancelled'],
    tableFields: ['invoiceNumber', 'amount', 'dueDate', 'status'],
    fields: [
      { name: 'clientName', label: 'Client / Company', type: 'text', required: true },
      { name: 'email', label: 'Customer Email', type: 'email' },
      { name: 'description', label: 'Description', type: 'textarea', colSpan: 2 },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'vatAmount', label: 'VAT / Tax', type: 'money' },
      { name: 'issueDate', label: 'Issue Date', type: 'date' },
      { name: 'dueDate', label: 'Due Date', type: 'date' }
    ]
  },
  {
    slug: 'payments',
    title: 'Payments',
    singular: 'Payment',
    group: 'Finance',
    description: 'Record manual, bank, cash, card and Stripe payments.',
    icon: CreditCard,
    defaultStatus: 'Received',
    statuses: ['Received', 'Pending', 'Failed', 'Refunded'],
    tableFields: ['invoiceNumber', 'amount', 'paymentDate', 'method', 'status'],
    fields: [
      { name: 'clientName', label: 'Client / Company', type: 'text', required: true },
      { name: 'invoiceNumber', label: 'Invoice Number', type: 'text' },
      { name: 'amount', label: 'Amount Received (AED)', type: 'money', required: true },
      { name: 'bankCharges', label: 'Bank Charges (if any)', type: 'money' },
      { name: 'paymentDate', label: 'Payment Date', type: 'date', required: true },
      { name: 'method', label: 'Payment Mode', type: 'select', options: ['Cash', 'Bank Transfer', 'Card Terminal', 'Cheque', 'Stripe'] },
      { name: 'paymentReceivedOn', label: 'Payment Received On', type: 'date' },
      { name: 'depositTo', label: 'Deposit To', type: 'select', options: ['Petty Cash', 'Bank Account', 'Cash Drawer', 'Stripe'], required: true },
      { name: 'reference', label: 'Reference#', type: 'text' },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 },
      { name: 'attachments', label: 'Attachments', type: 'file-multi', colSpan: 2, scan: true }
    ]
  },
  {
    // Cheques our company issues (separate from the inbound 'cheques' diary). Status and
    // reminder rules live in lib/outbound-cheques.ts.
    slug: 'outbound-cheques',
    title: 'Outbound Cheque Payments',
    singular: 'Outbound Cheque',
    group: 'Finance',
    description: 'Cheques issued by the company: due dates, clearing status, reminders 20, 5 and 1 day before the cheque date, and attachments.',
    icon: Landmark,
    defaultStatus: 'Issued',
    statuses: OUTBOUND_STATUSES,
    tableFields: ['chequeNumber', 'beneficiaryName', 'bankName', 'chequeDate', 'amount', 'property', 'status'],
    fields: [
      { name: 'chequeNumber', label: 'Cheque Number', type: 'text', required: true },
      { name: 'beneficiaryName', label: 'Beneficiary Name', type: 'text', required: true },
      { name: 'bankName', label: 'Bank Name (our account)', type: 'text', required: true },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'issueDate', label: 'Issue Date', type: 'date', required: true },
      { name: 'chequeDate', label: 'Cheque Date', type: 'date', required: true },
      { name: 'paymentPurpose', label: 'Payment Purpose', type: 'select', options: PAYMENT_PURPOSES, required: true },
      { name: 'purposeDetails', label: 'Payment Details', type: 'text', placeholder: 'e.g. Q4 rent, invoice #, PO #' },
      { name: 'relatedContract', label: 'Related Contract', type: 'select', optionsSource: 'contracts', optionsValueField: 'contractNumber', autofill: { targetField: 'property', sourceDataField: 'location' } },
      { name: 'property', label: 'Property / Building', type: 'text' },
      { name: 'clearedDate', label: 'Cleared On', type: 'date', showWhen: { field: 'status', equals: 'Cleared' } },
      { name: 'returnReason', label: 'Return Reason', type: 'text', showWhen: { field: 'status', equals: 'Returned' } },
      { name: 'replacedBy', label: 'Replaced By (new cheque number)', type: 'text', showWhen: { field: 'status', equals: 'Replaced' } },
      { name: 'chequeCopy', label: 'Cheque Copy', type: 'file', newRow: true, scan: true },
      { name: 'supportingDocuments', label: 'Supporting Payment Documents', type: 'file-multi', scan: true },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'recurring-billing',
    title: 'Recurring Billing',
    singular: 'Recurring Billing Rule',
    group: 'Finance',
    description: 'Auto-generate invoices for monthly/quarterly/yearly services.',
    icon: RefreshCcw,
    defaultStatus: 'Active',
    statuses: ['Active', 'Paused', 'Cancelled', 'Completed'],
    tableFields: ['clientName', 'serviceName', 'amount', 'frequency', 'nextRunAt', 'status'],
    fields: [
      { name: 'clientName', label: 'Client / Company', type: 'text', required: true },
      { name: 'serviceName', label: 'Service Name', type: 'text', required: true },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'frequency', label: 'Frequency', type: 'select', options: ['Weekly', 'Monthly', 'Quarterly', 'Yearly'] },
      { name: 'nextRunAt', label: 'Next Invoice Date', type: 'date' },
      { name: 'emailInvoice', label: 'Email Invoice Automatically', type: 'checkbox' },
      { name: 'notes', label: 'Notes', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'add-on-services',
    title: 'Add-On Services',
    singular: 'Add-On Service',
    group: 'Finance',
    description: 'Extra services such as mail handling, parking, printing and PRO services.',
    icon: PackagePlus,
    defaultStatus: 'Active',
    statuses: ['Active', 'Inactive'],
    tableFields: ['serviceName', 'category', 'unitPrice', 'recurring', 'status'],
    fields: [
      { name: 'serviceName', label: 'Service Name', type: 'text', required: true },
      { name: 'category', label: 'Category', type: 'select', options: ['Mail Handling', 'Phone Answering', 'Parking', 'Printing', 'Access Card', 'Locker', 'PRO Service', 'Company Formation', 'Other'] },
      { name: 'unitPrice', label: 'Unit Price', type: 'money' },
      { name: 'recurring', label: 'Recurring Service', type: 'checkbox' },
      { name: 'description', label: 'Description', type: 'textarea', colSpan: 2 }
    ]
  },
  {
    slug: 'payment-alerts',
    title: 'Payment Alerts',
    singular: 'Payment Alert',
    group: 'Finance',
    description: 'Overdue, due today and upcoming invoice alerts.',
    icon: BellRing,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  // Reports / Accounting — read-only views built from the records above (lib/reports.ts,
  // rendered by components/ReportPage.tsx). Master Admin only: no role is granted them.
  {
    slug: 'report-accounting',
    title: 'Accounting Report',
    singular: 'Accounting Report',
    group: 'Reports / Accounting',
    description: 'Revenue, money collected, pending and overdue payments, and income by month.',
    icon: BarChart3,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'report-occupancy',
    title: 'Office Occupancy Report',
    singular: 'Office Occupancy Report',
    group: 'Reports / Accounting',
    description: 'Occupied and available offices, occupancy percentage and a breakdown by building.',
    icon: Building,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'report-contracts',
    title: 'Contract Report',
    singular: 'Contract Report',
    group: 'Reports / Accounting',
    description: 'Active, new, renewed and expired contracts, and renewals coming up.',
    icon: FileBarChart,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'report-payments',
    title: 'Payment Report',
    singular: 'Payment Report',
    group: 'Reports / Accounting',
    description: 'Collected, pending and overdue payments, and upcoming cheques.',
    icon: Wallet,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'report-outbound-cheques',
    title: 'Outbound Cheque Report',
    singular: 'Outbound Cheque Report',
    group: 'Reports / Accounting',
    description: 'Cheques issued by the company by date, beneficiary, bank, status and property.',
    icon: Landmark,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
  {
    slug: 'staff-users',
    title: 'Staff Users',
    singular: 'Staff User',
    group: 'Admin',
    description: 'Master Admin creates staff accounts and grants granular permissions.',
    icon: ShieldCheck,
    defaultStatus: 'Active',
    statuses: ['Active', 'Suspended'],
    tableFields: ['name', 'email', 'role', 'status'],
    fields: [
      { name: 'clientRecordId', label: 'Linked Company (Tenant accounts only)', type: 'select', optionsSource: 'clients', autofill: { targetField: 'email', sourceDataField: 'email' } },
      { name: 'name', label: 'Name', type: 'text', required: true, hideWhen: { field: 'clientRecordId', notEmpty: true } },
      { name: 'email', label: 'Email', type: 'email', required: true },
      { name: 'role', label: 'Role', type: 'select', options: ['MASTER_ADMIN', 'RECEPTION', 'TENANT'] },
      { name: 'password', label: 'Temporary Password', type: 'password' }
    ]
  },
  {
    slug: 'settings',
    title: 'Settings',
    singular: 'Setting',
    group: 'Admin',
    description: 'Email templates and bank details used across quotations, invoices and contracts.',
    icon: Settings,
    statuses: [],
    fields: [],
    tableFields: [],
    systemOnly: true
  },
];

export const moduleMap = Object.fromEntries(modules.map((m) => [m.slug, m]));

export const moduleGroups = ['Dashboard', 'Communication', 'Property Management', 'Sales', 'Operations', 'Spaces', 'Clients', 'Finance', 'Reports / Accounting', 'Admin'] as const;
