import type { I18nPlugin, TranslationParams } from '../types';

/**
 * Escapes HTML special characters to prevent XSS attacks
 */
function escapeHtml(text: string): string {
  const htmlEscapeMap: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
    '/': '&#x2F;',
  };
  return text.replace(/[&<>"'/]/g, char => htmlEscapeMap[char]);
}

/**
 * Sanitizes href attribute to prevent javascript: and data: URIs
 */
function sanitizeHref(href: string): string {
  // Browsers ignore leading controls/spaces and tabs/newlines anywhere in a URL
  // ("java\tscript:" is "javascript:"), so remove them before checking the scheme.
  const trimmed = Array.from(href)
    .filter(char => char.charCodeAt(0) > 0x20 && char.charCodeAt(0) !== 0x7f)
    .join('')
    .toLowerCase();
  // Block javascript:, data:, vbscript:, and other dangerous protocols
  if (
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('vbscript:') ||
    trimmed.startsWith('file:')
  ) {
    return '#';
  }
  return escapeHtml(href);
}

/**
 * Inserts `{{name}}` parameters into a link URL so the complete URL is checked. The raw value
 * is used (no formatter); placeholders without a parameter are kept.
 */
function resolveHrefParams(href: string, params: TranslationParams): string {
  return href.replace(/\{\{([^}]+)\}\}/g, (match, placeholder: string) => {
    const name = placeholder.split(':')[0].trim();
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    const value = params[name];
    return value === null || value === undefined ? '' : String(value);
  });
}

/**
 * Converts `**bold**`, `*italic*`, `` `code` `` and `[text](url)` to HTML and escapes the
 * rest of the message. Interpolated `{{values}}` are HTML-escaped too. Register it after
 * `icuPlugin` so ICU arguments are escaped as part of the message.
 */
export function createMarkdownPlugin(): I18nPlugin {
  return {
    name: 'markdown',
    escapeValue: escapeHtml,
    transform: (_key, value, params, _locale) => {
      // Simple markdown transformations with XSS protection
      // We need to be careful not to double-escape
      let result = value;

      // Store placeholders for processed markdown to avoid conflicts
      const placeholders: string[] = [];
      let placeholderIndex = 0;

      // `code` -> <code>text</code>. Code spans go first: their content is literal (no
      // emphasis or links inside), and bold/italic/link text may contain them.
      result = result.replace(/`(.*?)`/g, (_, text) => {
        const placeholder = `__MARKDOWN_PLACEHOLDER_${placeholderIndex}__`;
        placeholders[placeholderIndex] = `<code>${escapeHtml(text)}</code>`;
        placeholderIndex++;
        return placeholder;
      });

      // [text](url) -> <a href="url">text</a>
      result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, href) => {
        const placeholder = `__MARKDOWN_PLACEHOLDER_${placeholderIndex}__`;
        // Parameters are inserted before the scheme check (a `{{url}}` parameter could be a
        // javascript: URL); braces are encoded so interpolation cannot change the URL later.
        const url = sanitizeHref(resolveHrefParams(href, params || {})).replace(/[{}]/g, brace =>
          brace === '{' ? '&#123;' : '&#125;'
        );
        placeholders[placeholderIndex] = `<a href="${url}">${escapeHtml(text)}</a>`;
        placeholderIndex++;
        return placeholder;
      });

      // **bold** -> <strong>text</strong>
      result = result.replace(/\*\*(.*?)\*\*/g, (_, text) => {
        const placeholder = `__MARKDOWN_PLACEHOLDER_${placeholderIndex}__`;
        placeholders[placeholderIndex] = `<strong>${escapeHtml(text)}</strong>`;
        placeholderIndex++;
        return placeholder;
      });

      // *italic* -> <em>text</em>
      result = result.replace(/\*(.*?)\*/g, (_, text) => {
        const placeholder = `__MARKDOWN_PLACEHOLDER_${placeholderIndex}__`;
        placeholders[placeholderIndex] = `<em>${escapeHtml(text)}</em>`;
        placeholderIndex++;
        return placeholder;
      });

      // Escape any remaining text that wasn't part of markdown
      result = escapeHtml(result);

      // Restore placeholders, newest first: an outer construct (`**[a](b)**`) holds the
      // placeholders created before it. A replacer function keeps `$&`, `$'` and `$$` in the
      // text literal (a replacement string would expand them).
      for (let i = placeholders.length - 1; i >= 0; i--) {
        result = result.replace(`__MARKDOWN_PLACEHOLDER_${i}__`, () => placeholders[i]);
      }

      return result;
    },
  };
}
