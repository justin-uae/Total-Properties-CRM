import { NextResponse } from 'next/server';
import { can, requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { PermissionAction } from '@prisma/client';
import { currency } from '@/lib/utils';
import { OUTBOUND_OPEN, UPCOMING_DAYS } from '@/lib/outbound-cheques';

const LOOKAHEAD_DAYS = 30;

type NotificationItem = {
  id: string;
  module: 'contracts' | 'documents' | 'outbound-cheques';
  label: string;
  clientName: string;
  expiryDate: string;
  overdue: boolean;
  reminderSent: boolean;
  /** Wording for the date line, e.g. "Expires" / "Overdue since". */
  upcomingText?: string;
  overdueText?: string;
};

export async function GET() {
  const user = await requireUser();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const horizon = new Date(today);
  horizon.setDate(horizon.getDate() + LOOKAHEAD_DAYS);

  const [contracts, documents, outbound] = await Promise.all([
    can(user, 'contracts', PermissionAction.VIEW)
      ? prisma.record.findMany({ where: { module: 'contracts', status: { notIn: ['Renewed', 'Expired', 'Cancelled'] } } })
      : Promise.resolve([]),
    can(user, 'documents', PermissionAction.VIEW)
      ? prisma.record.findMany({ where: { module: 'documents', status: { notIn: ['Expired', 'Archived', 'Missing'] } } })
      : Promise.resolve([]),
    can(user, 'outbound-cheques', PermissionAction.VIEW)
      ? prisma.record.findMany({ where: { module: 'outbound-cheques', status: { in: OUTBOUND_OPEN } } })
      : Promise.resolve([])
  ]);

  const items: NotificationItem[] = [];

  for (const r of contracts) {
    const d = (r.data as any) || {};
    const dateStr = d.endDate;
    if (!dateStr) continue;
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime()) || date > horizon) continue;
    items.push({
      id: r.id,
      module: 'contracts',
      label: `Contract ${d.contractNumber || ''}`.trim(),
      clientName: d.clientName || '',
      expiryDate: dateStr,
      overdue: date < today,
      reminderSent: Boolean(d.whatsappReminderSentAt)
    });
  }

  for (const r of documents) {
    const d = (r.data as any) || {};
    const dateStr = d.expiryDate;
    if (!dateStr) continue;
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime()) || date > horizon) continue;
    items.push({
      id: r.id,
      module: 'documents',
      label: `${d.documentType || 'Document'}${d.documentNumber ? ` (${d.documentNumber})` : ''}`,
      clientName: d.clientName || '',
      expiryDate: dateStr,
      overdue: date < today,
      reminderSent: Boolean(d.whatsappReminderSentAt)
    });
  }

  // Cheques we issued that are dated within the reminder window (or already due, not yet cleared).
  const chequeHorizon = new Date(today);
  chequeHorizon.setDate(chequeHorizon.getDate() + UPCOMING_DAYS);
  for (const r of outbound) {
    const d = (r.data as any) || {};
    if (!d.chequeDate) continue;
    const date = new Date(d.chequeDate);
    if (Number.isNaN(date.getTime()) || date > chequeHorizon) continue;
    items.push({
      id: r.id,
      module: 'outbound-cheques',
      label: `Outbound cheque ${d.chequeNumber || ''} · ${currency(d.amount)}`,
      clientName: d.beneficiaryName || '',
      expiryDate: d.chequeDate,
      overdue: date <= today,
      reminderSent: false,
      upcomingText: 'Cheque date',
      overdueText: 'Due since'
    });
  }

  items.sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());

  return NextResponse.json({ items, count: items.length });
}
