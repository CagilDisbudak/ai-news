import DOMPurify from 'dompurify';

let hooksInstalled = false;

function installHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'IMG') {
      node.setAttribute('loading', 'lazy');
      node.setAttribute('referrerpolicy', 'no-referrer');
    }
    // Haber içindeki bağlantılar yeni sekmede ve güvenli açılsın
    if (node.tagName === 'A' && node.getAttribute('href')) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer nofollow');
    }
    if (node.tagName === 'IFRAME') {
      const src = node.getAttribute('src') || '';
      if (!/^https:\/\/(www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com)\//.test(src)) {
        node.remove();
        return;
      }
      node.setAttribute('loading', 'lazy');
      node.setAttribute('allowfullscreen', '');
    }
  });
}

/**
 * RSS kaynaklarından gelen HTML'i temizler (XSS koruması).
 * Varsayılan: görseller kaldırılır (kapak görseli ayrıca gösterildiği için).
 * `keepImages`: okuma modunda makale içi görseller ve videolar korunur.
 */
export function sanitizeArticleHtml(html, { keepImages = false } = {}) {
  if (!html) return '';
  installHooks();
  const media = keepImages ? ['img', 'picture', 'source', 'video'] : [];
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'a', 'ul', 'ol', 'li', 'blockquote',
      'h2', 'h3', 'h4', 'h5', 'h6', 'figure', 'figcaption', 'table', 'thead', 'tbody',
      'tr', 'th', 'td', 'code', 'pre', 'hr', 'sup', 'sub', 'span', 'iframe', ...media,
    ],
    ALLOWED_ATTR: [
      'href', 'title', 'src', 'colspan', 'rowspan', 'target', 'rel', 'allowfullscreen', 'loading',
      ...(keepImages ? ['alt', 'srcset', 'sizes', 'width', 'height', 'controls', 'poster', 'type', 'playsinline'] : []),
    ],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i,
    ADD_TAGS: ['iframe'],
  })
    // Boş paragrafları ve art arda <br>'leri temizle
    .replace(/<p>(\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '')
    .replace(/(<br\s*\/?>\s*){3,}/gi, '<br><br>');
}
