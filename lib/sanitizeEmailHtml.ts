import sanitizeHtml from 'sanitize-html';

/**
 * Email HTML comes from arbitrary external senders (inbound mail) or from the CRM's rich-text
 * composer, and is never rendered or sent as-is: scripts, event handlers, forms, iframes and
 * javascript: URLs are stripped. The Email Center additionally renders inbound mail inside a
 * script-less sandboxed iframe, so this is one of two layers, not the only one.
 */
export function sanitizeEmailHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p', 'br', 'div', 'span', 'b', 'i', 'u', 's', 'strike', 'strong', 'em', 'small', 'big', 'sub', 'sup', 'font', 'center',
      'a', 'ul', 'ol', 'li', 'blockquote', 'img', 'hr', 'pre', 'code',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'colgroup', 'col',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6'
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'name', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      font: ['color', 'face', 'size'],
      table: ['width', 'border', 'cellpadding', 'cellspacing', 'bgcolor', 'align'],
      td: ['width', 'height', 'colspan', 'rowspan', 'bgcolor', 'align', 'valign'],
      th: ['width', 'height', 'colspan', 'rowspan', 'bgcolor', 'align', 'valign'],
      tr: ['bgcolor', 'align', 'valign'],
      col: ['width', 'span'],
      '*': ['style', 'align', 'dir']
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' })
    }
  });
}

/** Plain-text alternative for outgoing mail and list snippets. */
export function htmlToText(html: string): string {
  return String(html || '')
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function escapeHtml(value: unknown) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
