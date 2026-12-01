import { NextRequest, NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { prisma } from '@/lib/db';
import { EMAIL_MODULE, mailboxConfig, storePastedImages } from '@/lib/mailbox';
import { parseAddresses } from '@/lib/email-input';
import { htmlToText, sanitizeEmailHtml } from '@/lib/sanitizeEmailHtml';

/** Create or update a draft (drafts are CRM-only; they aren't pushed to the IMAP Drafts folder). */
export const POST = guarded(async (req: NextRequest) => {
  const user = await assertCan(EMAIL_MODULE, PermissionAction.EMAIL);
  const body = await req.json();
  const cfg = mailboxConfig();
  const html = await storePastedImages(sanitizeEmailHtml(String(body.html || '')));
  const text = htmlToText(html);
  const attachmentIds: string[] = Array.isArray(body.attachmentIds) ? body.attachmentIds.map(String) : [];
  const files = attachmentIds.length ? await prisma.fileObject.findMany({ where: { id: { in: attachmentIds } } }) : [];
  const data = {
    folder: 'drafts',
    direction: 'outbound',
    fromName: cfg.name,
    fromAddress: cfg.address || 'draft',
    // Drafts keep whatever was typed, even half-finished addresses.
    toAddresses: [...parseAddresses(body.to).list, ...parseAddresses(body.to).invalid.map((address) => ({ address }))],
    ccAddresses: parseAddresses(body.cc).list,
    bccAddresses: parseAddresses(body.bcc).list,
    subject: String(body.subject || ''),
    bodyHtml: html,
    bodyText: text,
    snippet: text.replace(/\s+/g, ' ').slice(0, 200),
    attachments: attachmentIds
      .map((id) => files.find((f) => f.id === id))
      .filter(Boolean)
      .map((f) => ({ fileId: f!.id, filename: f!.originalName, size: f!.size, contentType: f!.mimeType })),
    inReplyTo: body.inReplyTo || null,
    references: body.references || null,
    isRead: true,
    sentById: user.id,
    occurredAt: new Date()
  };
  const existing = body.id ? await prisma.emailMessage.findFirst({ where: { id: String(body.id), folder: 'drafts' } }) : null;
  const draft = existing
    ? await prisma.emailMessage.update({ where: { id: existing.id }, data })
    : await prisma.emailMessage.create({ data });
  return NextResponse.json({ id: draft.id });
});

