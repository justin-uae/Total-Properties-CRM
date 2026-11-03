import { NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { can, requireUser } from '@/lib/auth';
import { getCalendarEvents } from '@/lib/calendarEvents';

export async function GET() {
  const user = await requireUser();
  // Outbound cheques are company finances; only show them to users who can open that module.
  const showOutbound = can(user, 'outbound-cheques', PermissionAction.VIEW);
  const events = (await getCalendarEvents()).filter((e) => showOutbound || e.module !== 'outbound-cheques');
  return NextResponse.json({ events });
}
