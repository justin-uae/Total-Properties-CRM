import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import path from 'path';
import { PermissionAction } from '@prisma/client';
import { assertCan } from '@/lib/auth';
import { guarded } from '@/lib/api-guard';
import { prisma } from '@/lib/db';
import { uploadFile } from '@/lib/storage';
import { EMAIL_MODULE } from '@/lib/mailbox';

const MAX_BYTES = 15 * 1024 * 1024;
const BLOCKED_EXT = new Set(['.exe', '.bat', '.cmd', '.com', '.msi', '.scr', '.js', '.vbs', '.ps1', '.jar', '.sh', '.dll']);

/**
 * Upload for composer attachments (Email Center and Tenant Bulletin). Wider than the record
 * upload (/api/files/upload, PDF/images only): Office documents, spreadsheets, zips and so on are
 * normal email attachments. Executables are refused.
 */
export const POST = guarded(async (req: NextRequest) => {
  const form = await req.formData();
  const module = String(form.get('module') || EMAIL_MODULE) === 'tenant-bulletin' ? 'tenant-bulletin' : EMAIL_MODULE;
  const user = await assertCan(module, PermissionAction.EMAIL);
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ message: 'No file uploaded' }, { status: 400 });
  const ext = path.extname(file.name).toLowerCase();
  if (BLOCKED_EXT.has(ext)) return NextResponse.json({ message: `${ext} files can't be attached` }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ message: 'Maximum attachment size is 15 MB' }, { status: 400 });
  const buffer = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type || 'application/octet-stream';
  const storedName = `email/${crypto.randomBytes(20).toString('hex')}${ext.slice(0, 10)}`;
  await uploadFile(storedName, buffer, mimeType);
  const row = await prisma.fileObject.create({
    data: { module, originalName: file.name, storedName, mimeType, size: file.size, uploadedById: user.id, isPrivate: true }
  });
  return NextResponse.json({ file: { fileId: row.id, filename: row.originalName, size: row.size, contentType: row.mimeType } });
});
