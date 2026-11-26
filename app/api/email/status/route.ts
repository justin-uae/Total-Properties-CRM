import { NextRequest, NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { prisma } from '@/lib/db';
import { setSetting } from '@/lib/settings';
import { EMAIL_MODULE, SIGNATURE_KEY, getSignature, mailboxCanSend, mailboxConfig, readSyncState } from '@/lib/mailbox';
import { sanitizeEmailHtml } from '@/lib/sanitizeEmailHtml';

/** Mailbox connection status (never the credentials), folder counts and the signature. */
export const GET = guarded(async () => {
  await assertCan(EMAIL_MODULE, PermissionAction.VIEW);
  const cfg = mailboxConfig();
  const [sync, signature, unread, drafts] = await Promise.all([
    readSyncState(),
    getSignature(),
    prisma.emailMessage.count({ where: { folder: 'inbox', isRead: false, deletedAt: null, archivedAt: null } }),
    prisma.emailMessage.count({ where: { folder: 'drafts', deletedAt: null } })
  ]);
  return NextResponse.json({
    address: cfg.address,
    name: cfg.name,
    canReceive: Boolean(cfg.imap),
    canSend: mailboxCanSend(),
    lastSyncedAt: sync.lastSyncedAt || null,
    lastError: sync.lastError || null,
    signature,
    counts: { unread, drafts }
  });
});

export const PUT = guarded(async (req: NextRequest) => {
  await assertCan(EMAIL_MODULE, PermissionAction.EDIT);
  const body = await req.json();
  const signature = sanitizeEmailHtml(String(body.signature || '')).slice(0, 20000);
  await setSetting(SIGNATURE_KEY, signature);
  return NextResponse.json({ signature });
});
