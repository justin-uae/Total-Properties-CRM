import { NextRequest, NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { auditLog } from '@/lib/audit';
import { EMAIL_MODULE, sendFromMailbox, storePastedImages } from '@/lib/mailbox';
import { parseAddresses } from '@/lib/email-input';
import { sanitizeEmailHtml } from '@/lib/sanitizeEmailHtml';
import { ipFromHeaders } from '@/lib/utils';

export const POST = guarded(async (req: NextRequest) => {
  const user = await assertCan(EMAIL_MODULE, PermissionAction.EMAIL);
  const body = await req.json();
  const to = parseAddresses(body.to);
  const cc = parseAddresses(body.cc);
  const bcc = parseAddresses(body.bcc);
  const invalid = [...to.invalid, ...cc.invalid, ...bcc.invalid];
  if (invalid.length) return NextResponse.json({ message: `Invalid address: ${invalid.join(', ')}` }, { status: 400 });
  if (!to.list.length) return NextResponse.json({ message: 'Add at least one recipient' }, { status: 400 });
  const subject = String(body.subject || '').trim();
  if (!subject) return NextResponse.json({ message: 'Subject is required' }, { status: 400 });
  const html = await storePastedImages(sanitizeEmailHtml(String(body.html || '')));

  const sent = await sendFromMailbox({
    to: to.list,
    cc: cc.list,
    bcc: bcc.list,
    subject,
    html,
    attachmentIds: Array.isArray(body.attachmentIds) ? body.attachmentIds.map(String) : [],
    inReplyTo: body.inReplyTo || null,
    references: body.references || null,
    sentById: user.id,
    draftId: body.draftId || null
  });
  await auditLog({ userId: user.id, action: 'EMAIL_SENT', module: EMAIL_MODULE, recordId: sent.id, ipAddress: ipFromHeaders(req.headers), after: { to: to.list, cc: cc.list, subject } });
  return NextResponse.json({ id: sent.id });
});
