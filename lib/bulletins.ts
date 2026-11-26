import { prisma } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { BUSINESS_CENTRES } from '@/lib/modules';
import { emailFooterHtml } from '@/lib/mail';
import { BRAND_ACCENT } from '@/lib/pdfBranding';
import { loadAttachments, mailboxConfig, relayTransport } from '@/lib/mailbox';
import { escapeHtml, htmlToText } from '@/lib/sanitizeEmailHtml';
import { invalidEmail, splitEmails } from '@/lib/utils';
import { renderTemplate } from '@/lib/emailTemplates';

export const ALL_LOCATIONS = 'All Locations';
export const BULLETIN_CATEGORIES = ['Announcement', 'Maintenance Notice', 'Business Centre Update', 'Holiday / Office Hours', 'Urgent Notice', 'General'];

/** Only Active tenants receive bulletins — Prospect / On Hold / Leaving / Former are excluded. */
export const BULLETIN_TENANT_STATUS = 'Active';

export type BulletinTenant = { id: string; companyName: string; contactName: string; email: string; businessCentre: string; validEmail: boolean };
export type BulletinRecipientResult = { clientId: string; companyName: string; email: string; ok: boolean; error?: string };

export async function activeTenants(): Promise<BulletinTenant[]> {
  const clients = await prisma.record.findMany({ where: { module: 'clients', status: BULLETIN_TENANT_STATUS }, orderBy: { title: 'asc' } });
  return clients.map((c) => {
    const d = (c.data as any) || {};
    const email = splitEmails(d.email).join(', ');
    return {
      id: c.id,
      companyName: d.companyName || c.title,
      contactName: d.contactName || '',
      email,
      businessCentre: d.businessCentre || '',
      validEmail: Boolean(email) && !invalidEmail(email)
    };
  });
}

export function matchesLocation(tenant: BulletinTenant, location: string) {
  return location === ALL_LOCATIONS || tenant.businessCentre === location;
}

export function isValidLocation(location: string) {
  return location === ALL_LOCATIONS || BUSINESS_CENTRES.includes(location);
}

/** The branded wrapper every bulletin goes out in. bodyHtml has already been sanitized. */
export function bulletinEmailHtml(opts: { category: string; subject: string; bodyHtml: string; location: string; companyName: string }) {
  const locationLine = opts.location !== ALL_LOCATIONS ? ` · ${escapeHtml(opts.location)}` : '';
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#0f172a;max-width:640px">
  <div style="border-top:4px solid ${BRAND_ACCENT};padding:16px 0 8px">
    <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${BRAND_ACCENT}">${escapeHtml(opts.category)}${locationLine}</p>
    <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;color:#0f172a">${escapeHtml(opts.subject)}</h1>
  </div>
  <div style="padding:8px 0 4px">${opts.bodyHtml}</div>
  <p style="margin:18px 0 0;color:#334155">Kind regards,<br>${escapeHtml(opts.companyName)}<br>Business Centre Management</p>
  ${emailFooterHtml()}
</div>`;
}

function personalise(html: string, tenant: Pick<BulletinTenant, 'companyName' | 'contactName'>) {
  return renderTemplate(html, {
    companyName: escapeHtml(tenant.companyName || 'Valued Tenant'),
    contactName: escapeHtml(tenant.contactName || tenant.companyName || 'Valued Tenant')
  });
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }));
  return results;
}

/**
 * Bulletins go out through SendGrid (SMTP_*), from SMTP_FROM — already a verified SendGrid sender,
 * since invoices use it — with Reply-To set to the company mailbox so replies land in the Email Center.
 */
function senderFor(companyName: string) {
  const mailbox = mailboxConfig().address;
  return {
    from: process.env.SMTP_FROM || (mailbox ? `${companyName} <${mailbox}>` : `${companyName} <noreply@example.com>`),
    replyTo: mailbox || undefined
  };
}

/**
 * Sends one email per tenant (never a shared To/CC list, so tenants can't see each other's
 * addresses), via SendGrid with Reply-To set to the company mailbox so replies land in the Email Center.
 */
export async function sendBulletin(input: {
  subject: string;
  category: string;
  bodyHtml: string;
  location: string;
  audience: 'all' | 'selected';
  tenants: BulletinTenant[];
  attachmentIds: string[];
  copyTo?: string | null;
  sentById: string;
  sentByName: string;
}) {
  const settings = await getSettings();
  const companyName = String(settings.companyName || 'Total Business Centres');
  // Attachments are loaded before the pooled connection opens, so a failure here leaves nothing open.
  const { meta, mail: attachments } = await loadAttachments(input.attachmentIds);
  const transport = relayTransport({ pool: true });
  const sender = senderFor(companyName);
  const wrapped = bulletinEmailHtml({ category: input.category, subject: input.subject, bodyHtml: input.bodyHtml, location: input.location, companyName });

  const send = (to: string[], tenant: Pick<BulletinTenant, 'companyName' | 'contactName'>) => {
    const html = personalise(wrapped, tenant);
    return transport.sendMail({
      ...sender,
      to,
      subject: renderTemplate(input.subject, { companyName: tenant.companyName, contactName: tenant.contactName }),
      html,
      text: htmlToText(html),
      attachments
    });
  };

  try {
    const results = await mapLimit<BulletinTenant, BulletinRecipientResult>(input.tenants, 3, async (tenant) => {
      try {
        await send(splitEmails(tenant.email), tenant);
        return { clientId: tenant.id, companyName: tenant.companyName, email: tenant.email, ok: true };
      } catch (err: any) {
        return { clientId: tenant.id, companyName: tenant.companyName, email: tenant.email, ok: false, error: err?.message || 'Send failed' };
      }
    });

    if (input.copyTo) {
      await send([input.copyTo], { companyName: 'Valued Tenant', contactName: 'Valued Tenant' }).catch((err) => console.error('[bulletin] copy to sender failed', err));
    }

    const sentCount = results.filter((r) => r.ok).length;
    return prisma.bulletin.create({
      data: {
        subject: input.subject,
        category: input.category,
        bodyHtml: input.bodyHtml,
        location: input.location,
        audience: input.audience,
        recipients: results,
        attachments: meta,
        sentCount,
        failedCount: results.length - sentCount,
        sentById: input.sentById,
        sentByName: input.sentByName
      }
    });
  } finally {
    transport.close();
  }
}

/** A single preview copy to the person composing the bulletin — not logged in history. */
export async function sendBulletinTest(input: { subject: string; category: string; bodyHtml: string; location: string; attachmentIds: string[]; to: string }) {
  const settings = await getSettings();
  const companyName = String(settings.companyName || 'Total Business Centres');
  const transport = relayTransport();
  const { mail: attachments } = await loadAttachments(input.attachmentIds);
  const html = personalise(bulletinEmailHtml({ ...input, companyName }), { companyName: 'Sample Tenant LLC', contactName: 'Sample Contact' });
  await transport.sendMail({
    ...senderFor(companyName),
    to: input.to,
    subject: `[TEST] ${renderTemplate(input.subject, { companyName: 'Sample Tenant LLC', contactName: 'Sample Contact' })}`,
    html,
    text: htmlToText(html),
    attachments
  });
}
