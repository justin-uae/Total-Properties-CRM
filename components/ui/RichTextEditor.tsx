'use client';

import { Bold, ImagePlus, Italic, Link2, List, ListOrdered, RemoveFormatting, Underline } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Spinner } from '@/components/ui/Spinner';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_WIDTH = 600; // the usual email width

const imageWidth = (file: File) =>
  new Promise<number>((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const done = (width: number) => { URL.revokeObjectURL(url); resolve(width); };
    img.onload = () => done(img.naturalWidth);
    img.onerror = () => done(0);
    img.src = url;
  });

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
  disabled,
  uploadImage,
  onBusyChange
}: {
  initialHtml: string;
  resetKey: string | number;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
  /** Stores a picture and returns its address. Given this, pictures can be inserted or pasted. */
  uploadImage?: (file: File) => Promise<string>;
  /** True while a picture is uploading, so the form can hold off saving or sending. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const range = useRef<Range | null>(null);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState('');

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

  /** Remember the caret: choosing a file moves the focus away from the text. */
  function rememberCaret() {
    const sel = window.getSelection();
    range.current = sel?.rangeCount && ref.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
  }

  async function addImage(file: File | undefined) {
    if (!file || !uploadImage) return;
    setImageError('');
    if (!IMAGE_TYPES.includes(file.type)) return setImageError('Use a PNG, JPG, GIF or WebP image.');
    if (file.size > MAX_IMAGE_BYTES) return setImageError('Images can be up to 5 MB.');
    setUploading(true);
    onBusyChange?.(true);
    try {
      const [src, natural] = await Promise.all([uploadImage(file), imageWidth(file)]);
      const box = ref.current;
      if (!box) return;
      // A width attribute as well as CSS: Outlook ignores max-width.
      const img = document.createElement('img');
      img.setAttribute('src', src);
      img.setAttribute('alt', '');
      img.setAttribute('width', String(Math.min(natural || MAX_IMAGE_WIDTH, MAX_IMAGE_WIDTH)));
      img.setAttribute('style', 'max-width:100%;height:auto');
      const at = range.current && box.contains(range.current.startContainer) ? range.current : null;
      if (at) {
        at.deleteContents();
        at.insertNode(img);
      } else box.appendChild(img);
      onChange(box.innerHTML);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'The image could not be uploaded.');
    } finally {
      setUploading(false);
      onBusyChange?.(false);
    }
  }

  function onPaste(e: React.ClipboardEvent) {
    if (!uploadImage) return;
    const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
    // Word and Excel put a picture of the copied text on the clipboard too: keep the text then.
    if (!file || e.clipboardData.getData('text/plain').trim()) return;
    e.preventDefault();
    if (uploading) return;
    rememberCaret();
    addImage(file);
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
        {uploadImage && (
          <>
            <button
              type="button"
              title="Insert image"
              aria-label="Insert image"
              disabled={disabled || uploading}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { rememberCaret(); fileInput.current?.click(); }}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed"
            >
              {uploading ? <Spinner size="sm" /> : <ImagePlus className="h-4 w-4" />}
            </button>
            <input ref={fileInput} type="file" accept={IMAGE_TYPES.join(',')} className="hidden" onChange={(e) => { addImage(e.target.files?.[0]); e.target.value = ''; }} />
          </>
        )}
      </div>
      {imageError && <p className="px-4 pt-2 text-sm font-semibold text-red-600">{imageError}</p>}
      <div
        ref={ref}
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder}
        onPaste={onPaste}
        onInput={(e) => onChange((e.target as HTMLDivElement).innerHTML)}
        className="rich-editor prose-email overflow-y-auto px-4 py-3 text-sm leading-relaxed outline-none"
        style={{ minHeight, maxHeight: 520 }}
      />
    </div>
  );
}
