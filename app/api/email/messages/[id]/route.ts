import { NextRequest, NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { prisma } from '@/lib/db';
import { deleteFile } from '@/lib/storage';
import { EMAIL_MODULE, setImapSeen, type EmailAttachmentMeta } from '@/lib/mailbox';
import { escapeHtml, sanitizeEmailHtml } from '@/lib/sanitizeEmailHtml';

type Ctx = { params: Promise<{ id: string }> };

/** Full message. Opening an unread inbox message marks it read (here and on the IMAP server). */
export const GET = guarded(async (_req: NextRequest, { params }: Ctx) => {
  await assertCan(EMAIL_MODULE, PermissionAction.VIEW);
  const { id } = await params;
  const message = await prisma.emailMessage.findUnique({ where: { id } });
  if (!message) return NextResponse.json({ message: 'Email not found' }, { status: 404 });
  if (!message.isRead) {
    await prisma.emailMessage.update({ where: { id }, data: { isRead: true } });
    if (message.folder === 'inbox' && message.imapUid) setImapSeen([message.imapUid], true).catch(() => undefined);
  }
  const html = message.bodyHtml
    ? sanitizeEmailHtml(message.bodyHtml)
    : `<div style="white-space:pre-wrap">${escapeHtml(message.bodyText || '')}</div>`;
  return NextResponse.json({ message: { ...message, isRead: true, bodyHtml: undefined, safeHtml: html, rawHtml: message.folder === 'drafts' ? message.bodyHtml : undefined } });
});

/** Read / unread, star, archive, move to trash, restore. */
export const PATCH = guarded(async (req: NextRequest, { params }: Ctx) => {
  await assertCan(EMAIL_MODULE, PermissionAction.EDIT);
  const { id } = await params;
  const body = await req.json();
  const message = await prisma.emailMessage.findUnique({ where: { id } });
  if (!message) return NextResponse.json({ message: 'Email not found' }, { status: 404 });
  const data: Record<string, unknown> = {};
  if (typeof body.isRead === 'boolean') data.isRead = body.isRead;
  if (typeof body.isStarred === 'boolean') data.isStarred = body.isStarred;
  if (typeof body.archived === 'boolean') {
    data.archivedAt = body.archived ? new Date() : null;
    if (body.archived) data.isRead = true;
  }
  if (typeof body.deleted === 'boolean') data.deletedAt = body.deleted ? new Date() : null;
  const updated = await prisma.emailMessage.update({ where: { id }, data });
  if (typeof data.isRead === 'boolean' && data.isRead !== message.isRead && message.folder === 'inbox' && message.imapUid) {
    setImapSeen([message.imapUid], data.isRead as boolean).catch(() => undefined);
  }
  return NextResponse.json({ ok: true, isRead: updated.isRead, isStarred: updated.isStarred });
});

/**
 * Permanent delete — only from Trash, or a draft. Removes the CRM copy and its stored
 * attachments; the message on the mail server is left alone (sync never re-imports it,
 * because sync only fetches UIDs newer than the last one seen).
 */
export const DELETE = guarded(async (_req: NextRequest, { params }: Ctx) => {
  await assertCan(EMAIL_MODULE, PermissionAction.DELETE);
  const { id } = await params;
  const message = await prisma.emailMessage.findUnique({ where: { id } });
  if (!message) return NextResponse.json({ message: 'Email not found' }, { status: 404 });
  if (!message.deletedAt && message.folder !== 'drafts') {
    return NextResponse.json({ message: 'Move the email to Trash first' }, { status: 400 });
  }
  // Only stored attachments (composed / forwarded mail); synced ones live on the mail server.
  const fileIds = ((message.attachments as EmailAttachmentMeta[]) || []).map((a) => a.fileId).filter((f): f is string => Boolean(f));
  // An attachment can be shared with another message (forwarded, or a sent draft) — keep those.
  const unused: string[] = [];
  for (const fileId of fileIds) {
    const other = await prisma.emailMessage.findFirst({ where: { id: { not: id }, attachments: { array_contains: [{ fileId }] } }, select: { id: true } });
    if (!other) unused.push(fileId);
  }
  const orphaned = await prisma.fileObject.findMany({ where: { id: { in: unused }, module: EMAIL_MODULE } });
  await prisma.emailMessage.delete({ where: { id } });
  for (const file of orphaned) {
    await deleteFile(file.storedName).catch(() => undefined);
    await prisma.fileObject.delete({ where: { id: file.id } }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true });
});
