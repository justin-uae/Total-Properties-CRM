import { NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { prisma } from '@/lib/db';
import { EMAIL_MODULE, materializeAttachments } from '@/lib/mailbox';

/** Forwarding: copies this email's attachments from the mail server so the composer can send them. */
export const POST = guarded(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await assertCan(EMAIL_MODULE, PermissionAction.EMAIL);
  const { id } = await params;
  const message = await prisma.emailMessage.findUnique({ where: { id }, select: { id: true, folder: true, imapUid: true, attachments: true } });
  if (!message) return NextResponse.json({ message: 'Email not found' }, { status: 404 });
  try {
    return NextResponse.json({ attachments: await materializeAttachments(message) });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Could not fetch the attachments from the mail server' }, { status: 502 });
  }
});
