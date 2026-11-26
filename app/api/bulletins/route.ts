import { NextRequest, NextResponse } from 'next/server';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { auditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { ALL_LOCATIONS, BULLETIN_CATEGORIES, activeTenants, isValidLocation, matchesLocation, sendBulletin } from '@/lib/bulletins';
import { mailboxConfig } from '@/lib/mailbox';
import { sanitizeEmailHtml } from '@/lib/sanitizeEmailHtml';
import { ipFromHeaders } from '@/lib/utils';

const MODULE = 'tenant-bulletin';

/** Active tenants (for recipient picking) + the bulletin history. */
export const GET = guarded(async () => {
  await assertCan(MODULE, PermissionAction.VIEW);
  const [tenants, history] = await Promise.all([
    activeTenants(),
    prisma.bulletin.findMany({ orderBy: { createdAt: 'desc' }, take: 100 })
  ]);
  const cfg = mailboxConfig();
  return NextResponse.json({
    tenants,
    history,
    categories: BULLETIN_CATEGORIES,
    // Sent via SendGrid from SMTP_FROM; replies go to the mailbox (Reply-To).
    sender: process.env.SMTP_FROM || cfg.address || '',
    replyTo: cfg.address || '',
    canSend: Boolean(process.env.SMTP_HOST)
  });
});

export const POST = guarded(async (req: NextRequest) => {
  const user = await assertCan(MODULE, PermissionAction.EMAIL);
  const body = await req.json();
  const subject = String(body.subject || '').trim();
  const category = BULLETIN_CATEGORIES.includes(body.category) ? body.category : 'General';
  const location = String(body.location || ALL_LOCATIONS);
  const audience = body.audience === 'selected' ? 'selected' : 'all';
  const bodyHtml = sanitizeEmailHtml(String(body.html || ''));
  if (!subject) return NextResponse.json({ message: 'Subject is required' }, { status: 400 });
  if (!bodyHtml.replace(/<[^>]+>|&nbsp;|\s/g, '')) return NextResponse.json({ message: 'Write a message before sending' }, { status: 400 });
  if (!isValidLocation(location)) return NextResponse.json({ message: 'Unknown location' }, { status: 400 });

  // Recipients are always re-derived on the server: Active tenants at the chosen location with a
  // valid email — a selected id that is no longer Active (or is at another location) is dropped.
  const pool = (await activeTenants()).filter((t) => t.validEmail && matchesLocation(t, location));
  const selected = new Set<string>(Array.isArray(body.clientIds) ? body.clientIds.map(String) : []);
  const tenants = audience === 'selected' ? pool.filter((t) => selected.has(t.id)) : pool;
  if (!tenants.length) return NextResponse.json({ message: 'No active tenants with a valid email match this selection' }, { status: 400 });

  const bulletin = await sendBulletin({
    subject,
    category,
    bodyHtml,
    location,
    audience,
    tenants,
    attachmentIds: Array.isArray(body.attachmentIds) ? body.attachmentIds.map(String) : [],
    copyTo: body.sendCopy ? mailboxConfig().address || user.email : null,
    sentById: user.id,
    sentByName: user.name
  });
  await auditLog({
    userId: user.id,
    action: 'BULLETIN_SENT',
    module: MODULE,
    recordId: bulletin.id,
    ipAddress: ipFromHeaders(req.headers),
    after: { subject, category, location, audience, sent: bulletin.sentCount, failed: bulletin.failedCount }
  });
  return NextResponse.json({ bulletin });
});
