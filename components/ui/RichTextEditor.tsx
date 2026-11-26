'use client';

import { Bold, Italic, Link2, List, ListOrdered, RemoveFormatting, Underline } from 'lucide-react';
import { useEffect, useRef } from 'react';

/**
 * Lightweight rich-text box for composing email (Email Center, Tenant Bulletin). Uncontrolled:
 * `initialHtml` is loaded whenever `resetKey` changes, and every edit reports the HTML through
 * onChange. The server sanitizes whatever comes out of here before it is stored or sent.
 */
export function RichTextEditor({
  initialHtml,
  resetKey,
  onChange,
  placeholder = 'Write your message...',
  minHeight = 220,
  disabled
}: {
  initialHtml: string;
  resetKey: string | number;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.innerHTML = initialHtml || '';
    // Only reload on resetKey — reloading on every initialHtml change would move the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  function exec(command: string, value?: string) {
    ref.current?.focus();
    document.execCommand(command, false, value);
    if (ref.current) onChange(ref.current.innerHTML);
  }

  function addLink() {
    const url = window.prompt('Link address (https://...)');
    if (!url) return;
    const safe = /^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`;
    exec('createLink', safe);
  }

  const tools = [
    { icon: Bold, label: 'Bold', run: () => exec('bold') },
    { icon: Italic, label: 'Italic', run: () => exec('italic') },
    { icon: Underline, label: 'Underline', run: () => exec('underline') },
    { icon: List, label: 'Bulleted list', run: () => exec('insertUnorderedList') },
    { icon: ListOrdered, label: 'Numbered list', run: () => exec('insertOrderedList') },
    { icon: Link2, label: 'Insert link', run: addLink },
    { icon: RemoveFormatting, label: 'Clear formatting', run: () => exec('removeFormat') }
  ];

  return (
    <div className={`rounded-xl border border-slate-200 bg-white ${disabled ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap gap-1 border-b border-slate-100 p-1.5">
        {tools.map(({ icon: Icon, label, run }) => (
          <button
            key={label}
            type="button"
            title={label}
            aria-label={label}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={run}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed"
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
      <div
        ref={ref}
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder}
        onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
        className="rich-editor prose-email overflow-y-auto px-4 py-3 text-sm leading-relaxed outline-none"
        style={{ minHeight, maxHeight: 520 }}
      />
    </div>
  );
}
