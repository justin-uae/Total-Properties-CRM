'use client';

export function FilterSelect({ label, value, onChange, options, className = '' }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][]; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className={`input h-10 truncate ${value ? '!border-[rgb(var(--accent)/0.5)] font-semibold' : ''} ${className}`}>
      <option value="">{label}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
