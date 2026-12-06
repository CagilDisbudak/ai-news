import { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';

/**
 * YouTube (gizlilik dostu youtube-nocookie) veya doğrudan video dosyası.
 * HLS (m3u8) akışları Safari'de yerel, diğer tarayıcılarda hls.js ile oynatılır
 * (hls.js yalnızca gerektiğinde yüklenir).
 */
export default function VideoPlayer({ video, poster, title = 'Video', sourceUrl }) {
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);
  const src = video?.src || video?.url;
  const isHls = video?.hls || /\.m3u8/i.test(src || '');

  useEffect(() => {
    const el = ref.current;
    if (!el || video?.provider === 'youtube' || !src) return undefined;
    let hls;
    let cancelled = false;
    if (isHls && !el.canPlayType('application/vnd.apple.mpegurl')) {
      import('hls.js/light')
        .then(({ default: Hls }) => {
          if (cancelled) return;
          if (!Hls.isSupported()) return setFailed(true);
          hls = new Hls({ enableWorker: true });
          hls.on(Hls.Events.ERROR, (_e, data) => data.fatal && setFailed(true));
          hls.loadSource(src);
          hls.attachMedia(el);
        })
        .catch(() => setFailed(true));
    } else {
      el.src = src;
    }
    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [src, isHls, video?.provider]);

  if (!video) return null;

  if (video.provider === 'youtube') {
    return (
      <div className="relative w-full aspect-video bg-black">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video.id}?rel=0&modestbranding=1`}
          title={title}
          className="absolute inset-0 w-full h-full"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }

  if (failed) {
    return (
      <div className="w-full aspect-video bg-gray-100 dark:bg-dark-card flex flex-col items-center justify-center gap-3 text-sm text-gray-600 dark:text-gray-400">
        Video bu tarayıcıda oynatılamadı.
        {sourceUrl && (
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="btn-outline">
            Kaynağında izle <ExternalLink size={13} />
          </a>
        )}
      </div>
    );
  }

  return <video ref={ref} controls playsInline preload="metadata" poster={poster} className="w-full aspect-video bg-black" aria-label={title} />;
}
