'use client';

import { Download } from 'lucide-react';

/** Text a spreadsheet would run as a formula is prefixed so it stays text. */
function cell(value: unknown) {
  let s = String(value ?? '');
  if (/^[=@\t\r]/.test(s) || /^[+-](?![\d\s().-]*$)/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}

/** Saves rows as a CSV that Excel opens correctly (BOM, CRLF). */
export function downloadCsv(name: string, head: string[], rows: unknown[][]) {
  const csv = [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50" title="Download what is shown, as a spreadsheet">
      <Download className="h-4 w-4" /><span className="hidden sm:inline">Excel</span>
    </button>
  );
}
