import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export default function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (online) return null;
  return (
    <div role="status" className="bg-accent-600 text-white text-xs font-semibold text-center py-2 px-4 flex items-center justify-center gap-2">
      <WifiOff size={14} /> Çevrimdışısınız. Önbellekteki haberler gösteriliyor; bağlantı gelince otomatik güncellenecek.
    </div>
  );
}
