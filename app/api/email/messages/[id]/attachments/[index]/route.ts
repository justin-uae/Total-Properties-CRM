import { NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { prisma } from '@/lib/db';
import { EMAIL_MODULE, getImapAttachment, type EmailAttachmentMeta } from '@/lib/mailbox';

// Same rule as /api/files/[id]: attachments come from outside senders, so only types that can't
// carry script open inline on the CRM's origin — everything else downloads.
const SAFE_INLINE = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'text/plain'];

/** Streams one attachment of a synced email from the mail server (they aren't copied into storage). */
export const GET = guarded(async (req: Request, { params }: { params: Promise<{ id: string; index: string }> }) => {
  await assertCan(EMAIL_MODULE, PermissionAction.VIEW);
  const { id, index } = await params;
  const message = await prisma.emailMessage.findUnique({ where: { id }, select: { id: true, folder: true, imapUid: true, attachments: true } });
  if (!message) return NextResponse.json({ message: 'Email not found' }, { status: 404 });
  const meta = ((message.attachments as EmailAttachmentMeta[]) || []).find((a) => a.index === Number(index));
  if (!meta) return NextResponse.json({ message: 'Attachment not found' }, { status: 404 });
  if (meta.fileId) return NextResponse.redirect(new URL(`/api/files/${meta.fileId}`, req.url));

  try {
    const item = await getImapAttachment(message, Number(index));
    const contentType = meta.contentType || item.contentType;
    const forceDownload = new URL(req.url).searchParams.get('download') === 'true' || !SAFE_INLINE.includes(contentType);
    const name = meta.filename || item.filename;
    const asciiName = name.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
    return new NextResponse(new Uint8Array(item.content), {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `${forceDownload ? 'attachment' : 'inline'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600'
      }
    });
  } catch (err: any) {
    return NextResponse.json({ message: err?.message || 'Could not fetch the attachment from the mail server' }, { status: 502 });
  }
});
