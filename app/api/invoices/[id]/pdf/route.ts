import { NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { generateInvoicePdfBuffer } from '@/lib/invoicePdf';
import type { InvoiceItem } from '@/lib/invoice-calc';

/**
 * Download an invoice as PDF without emailing it — the same PDF sendInvoiceEmail() attaches.
 * `?inline=1` opens it in the browser instead of downloading.
 */
export const GET = guarded(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await assertCan('invoices', PermissionAction.VIEW);
  const { id } = await params;
  const invoice = await prisma.record.findUnique({ where: { id } });
  if (!invoice || invoice.module !== 'invoices') return NextResponse.json({ message: 'Invoice not found' }, { status: 404 });
  const data = (invoice.data as any) || {};

  // Older / imported invoices may have only an amount (+ VAT) and no line items: show it as one line.
  let items: InvoiceItem[] = Array.isArray(data.items) ? data.items : [];
  if (!items.length) {
    const amount = Number(data.amount || 0);
    const vat = Number(data.vatAmount || 0);
    items = [{ description: data.description || data.subject || 'Services', qty: 1, rate: amount, discountPct: 0, taxPct: amount ? Math.round((vat / amount) * 10000) / 100 : 0 }];
  }

  const settings = await getSettings();
  const pdf = await generateInvoicePdfBuffer({
    invoiceNumber: data.invoiceNumber || '',
    clientName: data.clientName || '',
    email: data.email,
    address: data.address,
    issueDate: data.issueDate,
    dueDate: data.dueDate,
    subject: data.subject,
    items,
    vatRegistered: data.vatRegistered,
    trnNumber: data.trnNumber,
    bankDetails: settings.bankDetails as Record<string, string> | undefined
  });

  const filename = `Invoice-${String(data.invoiceNumber || invoice.id).replace(/[^\w.-]+/g, '_')}.pdf`;
  const inline = new URL(req.url).searchParams.get('inline') === '1';
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${filename}"`,
      'Cache-Control': 'no-store'
    }
  });
});
