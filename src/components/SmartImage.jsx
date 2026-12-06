import { useState } from 'react';

/**
 * Hata durumunda yedek görsele geçen, yüklenince yumuşakça beliren <img>.
 * `fallback` de yüklenemezse nötr bir zemin kalır (kırık görsel ikonu görünmez).
 */
export default function SmartImage({ src, fallback, alt = '', className = '', imgClassName = '', eager = false, sizes }) {
  const [current, setCurrent] = useState(src || fallback);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [prevSrc, setPrevSrc] = useState(src);

  // Kaynak değişince durumu sıfırla (render sırasında, efektsiz)
  if (src !== prevSrc) {
    setPrevSrc(src);
    setCurrent(src || fallback);
    setLoaded(false);
    setFailed(false);
  }

  const handleError = () => {
    if (fallback && current !== fallback) {
      setCurrent(fallback);
    } else {
      setFailed(true);
    }
  };

  return (
    <div className={`relative overflow-hidden bg-gray-100 dark:bg-gray-800 ${className}`}>
      {!loaded && !failed && <div className="absolute inset-0 skeleton" aria-hidden="true" />}
      {!failed && current && (
        <img
          src={current}
          alt={alt}
          sizes={sizes}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          fetchpriority={eager ? 'high' : undefined}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={handleError}
          className={`w-full h-full object-cover transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'} ${imgClassName}`}
        />
      )}
    </div>
  );
}
