import type { EmailAddress } from '@/lib/mailbox';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Accepts "a@x.com, Name <b@y.com>; c@z.com" or [{name,address}] and returns clean addresses + any invalid entries. */
export function parseAddresses(value: unknown): { list: EmailAddress[]; invalid: string[] } {
  if (Array.isArray(value)) {
    const list = value
      .map((v: any) => (typeof v === 'string' ? { address: v } : { name: v?.name ? String(v.name) : undefined, address: String(v?.address || '') }))
      .map((v) => ({ ...v, address: v.address.trim().toLowerCase() }))
      .filter((v) => v.address);
    return { list: list.filter((v) => EMAIL_RE.test(v.address)), invalid: list.filter((v) => !EMAIL_RE.test(v.address)).map((v) => v.address) };
  }
  const parts = String(value || '').split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean);
  const list: EmailAddress[] = [];
  const invalid: string[] = [];
  for (const part of parts) {
    const m = part.match(/^(.*)<([^>]+)>$/);
    const address = (m ? m[2] : part).trim().toLowerCase();
    const name = m ? m[1].trim().replace(/^"|"$/g, '') || undefined : undefined;
    if (EMAIL_RE.test(address)) list.push({ name, address });
    else invalid.push(part);
  }
  return { list, invalid };
}
