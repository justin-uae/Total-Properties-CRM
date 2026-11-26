'use client';

import { Paperclip, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Spinner } from '@/components/ui/Spinner';

export type AttachmentRef = { fileId: string; filename: string; size: number; contentType: string; inline?: boolean };

export function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

/** Uploads composer attachments through /api/email/attachments and lists them as removable chips. */
export function AttachmentPicker({
  module,
  value,
  onChange,
  disabled
}: {
  module: 'email-center' | 'tenant-bulletin';
  value: AttachmentRef[];
  onChange: (next: AttachmentRef[]) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState('');

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    const added: AttachmentRef[] = [];
    setUploading(files.length);
    for (const file of Array.from(files)) {
      const form = new FormData();
      form.append('file', file);
      form.append('module', module);
      const res = await fetch('/api/email/attachments', { method: 'POST', body: form });
      const json = await res.json().catch(() => ({}));
      if (res.ok) added.push(json.file);
      else setError(`${file.name}: ${json.message || 'upload failed'}`);
      setUploading((n) => n - 1);
    }
    onChange([...value, ...added]);
    if (input.current) input.current.value = '';
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={disabled || uploading > 0} onClick={() => input.current?.click()} className="btn-secondary flex items-center gap-2">
          {uploading > 0 ? <Spinner size="sm" /> : <Paperclip className="h-4 w-4" />}
          {uploading > 0 ? `Uploading ${uploading}...` : 'Attach files'}
        </button>
        {value.map((a) => (
          <span key={a.fileId} className="inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-3 pr-1 text-xs">
            <a href={`/api/files/${a.fileId}`} target="_blank" rel="noreferrer" className="truncate font-semibold text-slate-700 hover:underline">{a.filename}</a>
            <span className="shrink-0 text-slate-400">{formatBytes(a.size)}</span>
            <button type="button" disabled={disabled} onClick={() => onChange(value.filter((v) => v.fileId !== a.fileId))} className="rounded-full p-1 text-slate-500 hover:bg-slate-200" aria-label={`Remove ${a.filename}`}>
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
      <input ref={input} type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
      {error && <p className="mt-2 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}
