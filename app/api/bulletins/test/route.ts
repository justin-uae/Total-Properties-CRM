import { NextRequest, NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { ALL_LOCATIONS, isValidLocation, sendBulletinTest } from '@/lib/bulletins';
import { sanitizeEmailHtml } from '@/lib/sanitizeEmailHtml';

/** Sends one preview of the bulletin to the logged-in user's own email address. */
export const POST = guarded(async (req: NextRequest) => {
  const user = await assertCan('tenant-bulletin', PermissionAction.EMAIL);
  const body = await req.json();
  const location = String(body.location || ALL_LOCATIONS);
  if (!isValidLocation(location)) return NextResponse.json({ message: 'Unknown location' }, { status: 400 });
  await sendBulletinTest({
    subject: String(body.subject || '(no subject)'),
    category: String(body.category || 'General'),
    bodyHtml: sanitizeEmailHtml(String(body.html || '')),
    location,
    attachmentIds: Array.isArray(body.attachmentIds) ? body.attachmentIds.map(String) : [],
    to: user.email
  });
  return NextResponse.json({ ok: true, to: user.email });
});
