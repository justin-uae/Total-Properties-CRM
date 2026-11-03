import { NextRequest, NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan, requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { auditLog } from '@/lib/audit';
import { moduleMap } from '@/lib/modules';
import { ipFromHeaders, recordTitle } from '@/lib/utils';
import { deleteFile } from '@/lib/storage';
import { meetingRoomClash } from '@/lib/meeting-rooms';
import { applyRolePermissions } from '@/lib/permissions';
import { OUTBOUND_REMINDER_DAYS, outboundAutoStatus, reminderFlag } from '@/lib/outbound-cheques';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const row = await prisma.record.findUnique({ where: { id }, include: { files: true } });
  if (!row) return NextResponse.json({ message: 'Not found' }, { status: 404 });
  await assertCan(row.module, PermissionAction.VIEW);
  return NextResponse.json({ record: row });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const body = await req.json();
  if (body.module === 'staff-users') {
    await assertCan('staff-users', PermissionAction.EDIT);
    const data = body.data || {};
    if (data.role === 'TENANT' && !data.clientRecordId) {
      return NextResponse.json({ message: 'Linked Company is required for the Tenant role' }, { status: 400 });
    }
    let name = String(data.name || '').trim();
    if (!name && data.clientRecordId) {
      const client = await prisma.record.findUnique({ where: { id: data.clientRecordId } });
      name = (client?.data as any)?.companyName || client?.title || '';
    }
    if (!name) return NextResponse.json({ message: 'Name is required' }, { status: 400 });
    const updated = await prisma.user.update({
      where: { id },
      data: {
        name,
        email: String(data.email || '').toLowerCase(),
        role: data.role,
        clientRecordId: data.clientRecordId || null,
        status: data.status === 'Suspended' ? 'SUSPENDED' : 'ACTIVE'
      }
    });
    await applyRolePermissions(id, data.role);
    await auditLog({ userId: user.id, action: 'UPDATE_USER', module: 'staff-users', recordId: id, ipAddress: ipFromHeaders(req.headers), after: data });
    return NextResponse.json({ user: updated });
  }
  const before = await prisma.record.findUnique({ where: { id } });
  if (!before) return NextResponse.json({ message: 'Not found' }, { status: 404 });
  await assertCan(before.module, PermissionAction.EDIT);
  const data = body.data || {};
  if (before.module === 'meeting-room-bookings') {
    const clash = await meetingRoomClash(data, id);
    if (clash) return NextResponse.json({ message: `Booking clash with ${clash.title}` }, { status: 409 });
  }
  let status = String(body.status || data.status || before.status);
  if (before.module === 'outbound-cheques') {
    data.status = status = outboundAutoStatus(status, data.chequeDate);
    // A new cheque date restarts the 20 / 5 / 1-day reminders.
    if ((before.data as any)?.chequeDate !== data.chequeDate) for (const d of OUTBOUND_REMINDER_DAYS) delete data[reminderFlag(d)];
  }
  const record = await prisma.record.update({
    where: { id },
    data: {
      title: recordTitle(before.module, data),
      status,
      source: data.source,
      location: data.location,
      dueAt: data.dueAt ? new Date(data.dueAt) : undefined,
      data
    }
  });
  await auditLog({ userId: user.id, action: 'UPDATE', module: before.module, recordId: id, ipAddress: ipFromHeaders(req.headers), before, after: record });
  return NextResponse.json({ record });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const before = await prisma.record.findUnique({ where: { id } });
  if (!before) {
    const staff = await prisma.user.findUnique({ where: { id } });
    if (staff) {
      await assertCan('staff-users', PermissionAction.DELETE);
      await prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
      await auditLog({ userId: user.id, action: 'SUSPEND_USER', module: 'staff-users', recordId: id, ipAddress: ipFromHeaders(req.headers), before: staff });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ message: 'Not found' }, { status: 404 });
  }
  await assertCan(before.module, PermissionAction.DELETE);
  const attachedFiles = await prisma.fileObject.findMany({ where: { recordId: id } });
  await prisma.record.delete({ where: { id } });
  await Promise.allSettled(attachedFiles.map((f) => deleteFile(f.storedName)));
  await auditLog({ userId: user.id, action: 'DELETE', module: before.module, recordId: id, ipAddress: ipFromHeaders(req.headers), before });
  return NextResponse.json({ ok: true });
}
