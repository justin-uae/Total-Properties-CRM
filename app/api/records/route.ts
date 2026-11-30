import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { PermissionAction } from '@prisma/client';
import { assertCan, requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { auditLog } from '@/lib/audit';
import { moduleMap } from '@/lib/modules';
import { ipFromHeaders, publicToken, recordTitle, stampUpdatedBy } from '@/lib/utils';
import { meetingRoomClash } from '@/lib/meeting-rooms';
import { generateTicketNumber } from '@/lib/tickets';
import { generateContractNumber } from '@/lib/contracts';
import { generateInvoiceNumber } from '@/lib/invoices';
import { generateQuotationNumber } from '@/lib/quotations';
import { applyRolePermissions } from '@/lib/permissions';
import { outboundAutoStatus } from '@/lib/outbound-cheques';
import { isPmModule, PM_COMPANY_CHILDREN, PM_REQUIREMENTS } from '@/lib/property-management';

export async function GET(req: NextRequest) {
  await requireUser();
  const module = req.nextUrl.searchParams.get('module') || '';
  if (!moduleMap[module]) return NextResponse.json({ message: 'Unknown module' }, { status: 404 });
  await assertCan(module, PermissionAction.VIEW);
  if (module === 'staff-users') {
    const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 500 });
    return NextResponse.json({
      records: users.map((u) => ({
        id: u.id,
        module: 'staff-users',
        title: u.name,
        status: u.status === 'ACTIVE' ? 'Active' : 'Suspended',
        data: { name: u.name, email: u.email, role: u.role, clientRecordId: u.clientRecordId, status: u.status === 'ACTIVE' ? 'Active' : 'Suspended' },
        createdAt: u.createdAt,
        updatedAt: u.updatedAt
      }))
    });
  }
  // Property Management child records can be narrowed to one management company.
  const companyId = req.nextUrl.searchParams.get('companyId');
  const where = companyId && PM_COMPANY_CHILDREN.includes(module) ? { module, data: { path: ['companyId'], equals: companyId } } : { module };
  const records = await prisma.record.findMany({ where, orderBy: { createdAt: 'desc' }, take: PM_COMPANY_CHILDREN.includes(module) ? 5000 : 500 });
  return NextResponse.json({ records });
}

export async function POST(req: NextRequest) {
  const user = await requireUser();
  const body = await req.json();
  const module = String(body.module || '');
  if (!moduleMap[module]) return NextResponse.json({ message: 'Unknown module' }, { status: 404 });
  await assertCan(module, PermissionAction.CREATE);
  const data = body.data || {};
  let status = String(body.status || data.status || moduleMap[module].defaultStatus || 'New');
  if (module === 'outbound-cheques') data.status = status = outboundAutoStatus(status, data.chequeDate);

  if (module === 'meeting-room-bookings') {
    const clash = await meetingRoomClash(data);
    if (clash) return NextResponse.json({ message: `Booking clash with ${clash.title}` }, { status: 409 });
  }

  if (module === 'staff-users') {
    const password = String(data.password || '');
    if (!password) return NextResponse.json({ message: 'Password is required for new staff users' }, { status: 400 });
    const role = data.role || 'TENANT';
    if (role === 'TENANT' && !data.clientRecordId) {
      return NextResponse.json({ message: 'Linked Company is required for the Tenant role' }, { status: 400 });
    }
    let name = String(data.name || '').trim();
    if (!name && data.clientRecordId) {
      const client = await prisma.record.findUnique({ where: { id: data.clientRecordId } });
      name = (client?.data as any)?.companyName || client?.title || '';
    }
    if (!name) return NextResponse.json({ message: 'Name is required' }, { status: 400 });
    const created = await prisma.user.create({
      data: {
        name,
        email: String(data.email).toLowerCase(),
        role,
        clientRecordId: data.clientRecordId || null,
        passwordHash: await bcrypt.hash(password, 12),
        mustChangePassword: true
      }
    });
    await applyRolePermissions(created.id, role);
    await auditLog({ userId: user.id, action: 'CREATE_USER', module, recordId: created.id, ipAddress: ipFromHeaders(req.headers), after: data });
    return NextResponse.json({ user: created });
  }

  if (isPmModule(module)) stampUpdatedBy(data, user);

  // One requirements sheet per management company.
  if (module === PM_REQUIREMENTS) {
    const exists = await prisma.record.findFirst({ where: { module, data: { path: ['companyId'], equals: data.companyId || '' } }, select: { id: true } });
    if (exists) return NextResponse.json({ message: 'This company already has leasing requirements. Refresh the page to edit them.' }, { status: 409 });
  }

  if (module === 'maintenance') {
    data.ticketNumber = await generateTicketNumber();
    data.reportedAt = new Date().toISOString();
    data.createdByStaff = true;
  }

  if (module === 'contracts') {
    data.contractNumber = await generateContractNumber();
  }

  if (module === 'invoices') {
    data.invoiceNumber = await generateInvoiceNumber();
  }

  if (module === 'quotations') {
    data.quoteNumber = await generateQuotationNumber();
  }

  const record = await prisma.record.create({
    data: {
      module,
      title: recordTitle(module, data),
      status,
      source: data.source,
      location: data.location,
      dueAt: data.dueAt ? new Date(data.dueAt) : undefined,
      publicToken: ['invoices', 'quotations'].includes(module) ? publicToken(module === 'invoices' ? 'inv' : 'quote') : undefined,
      createdById: user.id,
      data
    }
  });
  await auditLog({ userId: user.id, action: 'CREATE', module, recordId: record.id, ipAddress: ipFromHeaders(req.headers), after: data });
  return NextResponse.json({ record });
}
