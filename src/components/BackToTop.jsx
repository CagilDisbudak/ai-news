import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export default function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        setVisible(window.scrollY > 900);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed bottom-[84px] left-4 lg:bottom-6 lg:left-6 z-40 w-11 h-11 flex items-center justify-center border-2 border-black dark:border-gray-200 bg-paper dark:bg-dark-bg text-black dark:text-white shadow-hard dark:shadow-none hover:bg-hl hover:text-ink transition-colors animate-fadeIn"
      aria-label="Sayfanın başına dön"
      title="Başa dön"
    >
      <ArrowUp size={18} />
    </button>
  );
}
