'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, FileImage, FileSpreadsheet, FileText, Upload, X } from 'lucide-react';
import { Spinner } from '@/components/ui/Spinner';
import { formatBytes } from '@/components/ui/AttachmentPicker';

export type FileRef = { id: string; name: string; mimeType: string; size?: number };

export function fileIcon(mime: string) {
  if (mime.startsWith('image/')) return { Icon: FileImage, tone: 'bg-sky-50 text-sky-600' };
  if (mime.includes('spreadsheet') || mime.includes('excel') || mime === 'text/csv') return { Icon: FileSpreadsheet, tone: 'bg-emerald-50 text-emerald-600' };
  if (mime.includes('word')) return { Icon: FileText, tone: 'bg-blue-50 text-blue-600' };
  return { Icon: FileText, tone: 'bg-rose-50 text-rose-600' };
}

/** PDFs and images open in the browser; everything else can only be downloaded. */
const canPreview = (mime: string) => mime === 'application/pdf' || mime.startsWith('image/');

/** A file: click the name to open it (PDF / image) and the arrow to download it. */
export function FileChip({ file }: { file: FileRef }) {
  const { Icon, tone } = fileIcon(file.mimeType);
  const preview = canPreview(file.mimeType);
  const download = `/api/files/${file.id}?download=true`;
  return (
    <span className="inline-flex max-w-full items-stretch overflow-hidden rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 transition hover:border-slate-300">
      <a href={preview ? `/api/files/${file.id}` : download} target={preview ? '_blank' : undefined} rel={preview ? 'noopener noreferrer' : undefined}
        title={`${preview ? 'Open' : 'Download'} ${file.name}`} className="flex min-w-0 max-w-[14rem] items-center gap-2 py-1 pl-1 pr-2 transition hover:bg-slate-50">
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${tone}`}><Icon className="h-3.5 w-3.5" /></span>
        <span className="truncate">{file.name}</span>
      </a>
      <a href={download} title={`Download ${file.name}`} aria-label={`Download ${file.name}`} className="flex items-center border-l border-slate-200 px-2 text-slate-400 transition hover:bg-slate-50 hover:text-slate-700">
        <Download className="h-3 w-3" />
      </a>
    </span>
  );
}

// Some computers report no type for Office / CSV files; fall back to the extension.
const TYPE_BY_EXT: Record<string, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
};

function withType(file: File) {
  if (file.type) return file;
  const type = TYPE_BY_EXT[file.name.split('.').pop()?.toLowerCase() || ''];
  return type ? new File([file], file.name, { type }) : file;
}

const titleFromName = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();

/**
 * Files of one record being added or edited. New uploads are removed again if the form closes
 * unsaved; files already on the record are only deleted once `commit` runs after a save.
 */
export function useFileUploads({ module, initial, onFirstName }: { module: string; initial?: FileRef[]; onFirstName?: (title: string) => void }) {
  const [files, setFiles] = useState<FileRef[]>(initial || []);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState('');
  const fresh = useRef(new Set<string>());
  const dropped = useRef(new Set<string>());

  useEffect(() => {
    const ids = fresh.current;
    return () => ids.forEach((id) => { fetch(`/api/files/${id}`, { method: 'DELETE' }).catch(() => undefined); });
  }, []);

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setError('');
    const picked = Array.from(list);
    const failed: string[] = [];
    setUploading((n) => n + picked.length);
    for (const file of picked) {
      try {
        const fd = new FormData();
        fd.append('file', withType(file));
        fd.append('module', module);
        fd.append('field', 'files');
        const res = await fetch('/api/files/upload', { method: 'POST', body: fd });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json.message);
        fresh.current.add(json.file.id);
        setFiles((prev) => [...prev, { id: json.file.id, name: json.file.originalName, mimeType: json.file.mimeType, size: json.file.size }]);
        onFirstName?.(titleFromName(file.name));
      } catch (err: any) {
        failed.push(`${file.name}: ${err.message || 'upload failed'}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (failed.length) setError(failed.join(' · '));
  }

  function remove(file: FileRef) {
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
    if (fresh.current.delete(file.id)) fetch(`/api/files/${file.id}`, { method: 'DELETE' }).catch(() => undefined);
    else dropped.current.add(file.id);
  }

  /** Call once the record is saved: links new files to it and deletes the removed ones. */
  async function commit(recordId: string) {
    const link = Array.from(fresh.current);
    const gone = Array.from(dropped.current);
    fresh.current.clear();
    dropped.current.clear();
    await Promise.allSettled([
      ...link.map((id) => fetch(`/api/files/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recordId }) })),
      ...gone.map((id) => fetch(`/api/files/${id}`, { method: 'DELETE' }))
    ]);
  }

  return { files, uploading, error, add, remove, commit };
}

export function FileDropzone({ uploads, accept, hint, disabled }: { uploads: ReturnType<typeof useFileUploads>; accept: string; hint: string; disabled?: boolean }) {
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { files, uploading } = uploads;
  const busy = disabled || uploading > 0;
  return (
    <div className="space-y-2">
      <button type="button" onClick={() => input.current?.click()} disabled={busy}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) uploads.add(e.dataTransfer.files); }}
        className={`flex w-full flex-col items-center rounded-2xl border-2 border-dashed px-6 py-6 text-center transition ${drag ? 'border-[rgb(var(--accent))] bg-[rgb(var(--accent)/0.05)]' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}>
        {uploading > 0 ? <Spinner /> : <Upload className="h-6 w-6 text-slate-400" />}
        <span className="mt-2 text-sm font-semibold text-slate-700">{uploading > 0 ? `Uploading ${uploading} file${uploading === 1 ? '' : 's'}...` : 'Drop files here or click to choose'}</span>
        <span className="mt-0.5 text-xs text-slate-400">{hint}</span>
      </button>
      <input ref={input} type="file" multiple accept={accept} className="hidden" onChange={async (e) => { const el = e.target; await uploads.add(el.files); el.value = ''; }} />
      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((f) => {
            const { Icon, tone } = fileIcon(f.mimeType);
            return (
              <li key={f.id} className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-2.5 py-2 text-sm">
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{f.name}</span>
                {f.size ? <span className="shrink-0 text-xs text-slate-400">{formatBytes(f.size)}</span> : null}
                <button type="button" onClick={() => uploads.remove(f)} disabled={busy} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label={`Remove ${f.name}`}><X className="h-3.5 w-3.5" /></button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
