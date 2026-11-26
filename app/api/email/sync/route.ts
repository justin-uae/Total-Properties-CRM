import { NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { EMAIL_MODULE, syncMailbox } from '@/lib/mailbox';

export const POST = guarded(async () => {
  await assertCan(EMAIL_MODULE, PermissionAction.VIEW);
  const result = await syncMailbox();
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
});
