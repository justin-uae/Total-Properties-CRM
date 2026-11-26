import { NextRequest, NextResponse } from 'next/server';
import { PermissionAction, Prisma } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { prisma } from '@/lib/db';
import { EMAIL_MODULE } from '@/lib/mailbox';

const PAGE_SIZE = 50;

const FOLDER_FILTERS: Record<string, Prisma.EmailMessageWhereInput> = {
  inbox: { folder: 'inbox', deletedAt: null, archivedAt: null },
  sent: { folder: 'sent', deletedAt: null, archivedAt: null },
  drafts: { folder: 'drafts', deletedAt: null },
  starred: { isStarred: true, deletedAt: null },
  archive: { archivedAt: { not: null }, deletedAt: null },
  trash: { deletedAt: { not: null } }
};

export const GET = guarded(async (req: NextRequest) => {
  await assertCan(EMAIL_MODULE, PermissionAction.VIEW);
  const params = req.nextUrl.searchParams;
  const folder = params.get('folder') || 'inbox';
  const base = FOLDER_FILTERS[folder];
  if (!base) return NextResponse.json({ message: 'Unknown folder' }, { status: 400 });
  const q = (params.get('q') || '').trim();
  const page = Math.max(0, Number(params.get('page') || 0));
  const unreadOnly = params.get('unread') === '1';

  const where: Prisma.EmailMessageWhereInput = {
    AND: [
      base,
      unreadOnly ? { isRead: false } : {},
      q
        ? {
            OR: [
              { subject: { contains: q, mode: 'insensitive' } },
              { fromAddress: { contains: q, mode: 'insensitive' } },
              { fromName: { contains: q, mode: 'insensitive' } },
              { bodyText: { contains: q, mode: 'insensitive' } }
            ]
          }
        : {}
    ]
  };

  const [messages, total] = await Promise.all([
    prisma.emailMessage.findMany({
      where,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      skip: page * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, folder: true, direction: true, fromName: true, fromAddress: true, toAddresses: true, subject: true,
        snippet: true, attachments: true, isRead: true, isStarred: true, archivedAt: true, deletedAt: true, occurredAt: true
      }
    }),
    prisma.emailMessage.count({ where })
  ]);

  return NextResponse.json({
    messages: messages.map(({ attachments, ...m }) => ({
      ...m,
      hasAttachments: Array.isArray(attachments) && (attachments as any[]).some((a) => !a.inline)
    })),
    total,
    page,
    pageSize: PAGE_SIZE
  });
});
