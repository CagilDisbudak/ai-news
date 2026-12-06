import { useEffect, useRef, useState } from 'react';
import { Check, Link2, Share2 } from 'lucide-react';

const WhatsAppIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

const XIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const TelegramIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
  </svg>
);

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

const btn =
  'flex items-center justify-center w-8 h-8 bg-black text-white dark:bg-white dark:text-black hover:opacity-70 transition-opacity';

export default function ShareButtons({ title, url, compact = false }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const encodedTitle = encodeURIComponent(title);
  const encodedUrl = encodeURIComponent(url);

  const handleCopy = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (await copyText(url)) {
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleNative = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.share({ title, url });
    } catch {
      /* kullanıcı vazgeçti */
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={canNativeShare ? handleNative : handleCopy}
        className="inline-flex items-center gap-1 text-gray-400 hover:text-black dark:hover:text-white transition-colors"
        aria-label={canNativeShare ? 'Paylaş' : 'Bağlantıyı kopyala'}
        title={copied ? 'Kopyalandı!' : canNativeShare ? 'Paylaş' : 'Bağlantıyı kopyala'}
      >
        {copied ? <Check size={16} /> : <Share2 size={16} />}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs font-bold uppercase tracking-widest text-gray-500 mr-1">Paylaş:</span>
      <a href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`} target="_blank" rel="noopener noreferrer" className={btn} aria-label="WhatsApp ile paylaş">
        <WhatsAppIcon />
      </a>
      <a href={`https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`} target="_blank" rel="noopener noreferrer" className={btn} aria-label="X (Twitter) ile paylaş">
        <XIcon />
      </a>
      <a href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`} target="_blank" rel="noopener noreferrer" className={btn} aria-label="Telegram ile paylaş">
        <TelegramIcon />
      </a>
      <button type="button" onClick={handleCopy} className={btn} aria-label="Bağlantıyı kopyala" title="Bağlantıyı kopyala">
        {copied ? <Check size={14} /> : <Link2 size={14} />}
      </button>
      {canNativeShare && (
        <button type="button" onClick={handleNative} className={btn} aria-label="Diğer uygulamalarla paylaş">
          <Share2 size={14} />
        </button>
      )}
      <span aria-live="polite" className="text-xs font-mono text-gray-500 min-w-[5rem]">
        {copied ? 'Kopyalandı!' : ''}
      </span>
    </div>
  );
}
