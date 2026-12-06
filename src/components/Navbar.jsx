import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { Bookmark, Menu, Moon, Shield, ShieldOff, Sun, X } from 'lucide-react';
import WeatherWidget from './WeatherWidget';
import { CATEGORIES } from '../config/feeds';
import { usePreferences } from '../context/PreferencesContext';

const PAGES = [
  { to: '/', label: 'Ana Sayfa', end: true },
  { to: '/finans', label: 'Finans' },
  { to: '/spor', label: 'Spor' },
  { to: '/kaydedilenler', label: 'Kaydedilenler' },
];

const categoryHref = (key) => (key === 'all' ? '/' : `/?kategori=${encodeURIComponent(key)}`);

const Navbar = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { theme, toggleTheme, shield, toggleShield, bookmarks } = usePreferences();

  const isHome = location.pathname === '/';
  const activeCategory = isHome ? searchParams.get('kategori') || 'all' : null;

  // Sayfa değişince mobil menüyü kapat
  const [prevPath, setPrevPath] = useState(location.pathname + location.search);
  if (prevPath !== location.pathname + location.search) {
    setPrevPath(location.pathname + location.search);
    if (menuOpen) setMenuOpen(false);
  }

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    // Menü yalnızca lg altında var; pencere genişlerse kapat (aksi halde kaydırma kilidi kalır)
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onResize = (e) => e.matches && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    desktop.addEventListener?.('change', onResize);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      desktop.removeEventListener?.('change', onResize);
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const today = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <header className="bg-white dark:bg-dark-bg transition-colors duration-300">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="py-4 md:py-6 grid grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-gray-200 dark:border-dark-border">
            {/* Sol: tarih + hava durumu */}
            <div className="hidden md:flex flex-col gap-1 min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-widest text-gray-500 truncate">{today}</span>
              <WeatherWidget />
            </div>
            {/* Orta: logo */}
            <Link to="/" className="text-left md:text-center block group min-w-0" aria-label="The AI News ana sayfa">
              <span className="block text-3xl sm:text-4xl md:text-5xl font-serif font-black tracking-tight text-black dark:text-white uppercase leading-none">
                The AI News
              </span>
              <span className="block text-[9px] md:text-xs font-serif uppercase tracking-[0.12em] md:tracking-[0.25em] text-gray-500 mt-1.5 truncate">
                Yapay Zeka Destekli Güncel Bülten
              </span>
            </Link>

            {/* Sağ: kontroller */}
            <div className="flex items-center justify-end gap-1 md:gap-2">
              <nav aria-label="Bölümler" className="hidden lg:flex items-center gap-2 mr-2">
                <NavLink
                  to="/finans"
                  className={({ isActive }) =>
                    `text-xs font-bold uppercase tracking-widest border-2 border-black dark:border-white px-2 py-1 transition-colors ${
                      isActive ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-black dark:text-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black'
                    }`
                  }
                >
                  Finans
                </NavLink>
                <NavLink
                  to="/spor"
                  className={({ isActive }) =>
                    `text-xs font-bold uppercase tracking-widest border-2 border-black dark:border-white px-2 py-1 transition-colors ${
                      isActive ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-black dark:text-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black'
                    }`
                  }
                >
                  Spor
                </NavLink>
              </nav>

              <Link to="/kaydedilenler" className="icon-btn relative hidden sm:inline-flex" aria-label={`Kaydedilenler (${bookmarks.length})`} title="Kaydedilenler">
                <Bookmark size={19} />
                {bookmarks.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-accent-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {bookmarks.length > 99 ? '99+' : bookmarks.length}
                  </span>
                )}
              </Link>

              <button
                type="button"
                onClick={toggleShield}
                aria-pressed={shield}
                className={`icon-btn ${shield ? '' : 'text-gray-400 dark:text-gray-500'}`}
                title={shield ? 'Clickbait Kalkanı açık: abartılı başlıklar sadeleştiriliyor' : 'Clickbait Kalkanı kapalı'}
                aria-label="Clickbait Kalkanı"
              >
                {shield ? <Shield size={19} fill="currentColor" fillOpacity={0.15} /> : <ShieldOff size={19} />}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="icon-btn"
                aria-label={theme === 'dark' ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
                title={theme === 'dark' ? 'Aydınlık tema' : 'Karanlık tema'}
              >
                {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
              </button>

              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="icon-btn lg:hidden"
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                aria-label={menuOpen ? 'Menüyü kapat' : 'Menüyü aç'}
              >
                {menuOpen ? <X size={22} /> : <Menu size={22} />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Yapışkan kategori çubuğu: tüm sayfalarda görünür, yatay kaydırılabilir */}
      <div className="sticky top-0 z-40 bg-white/95 dark:bg-dark-bg/95 backdrop-blur border-b-2 border-black dark:border-white transition-colors">
        <nav aria-label="Kategoriler" className="max-w-6xl mx-auto px-2 sm:px-6 lg:px-8">
          <ul className="flex md:justify-center gap-1 overflow-x-auto no-scrollbar py-1">
            {CATEGORIES.map((cat) => (
              <li key={cat.key}>
                <Link
                  to={categoryHref(cat.key)}
                  className={`filter-btn block ${activeCategory === cat.key ? 'active' : ''}`}
                  aria-current={activeCategory === cat.key ? 'page' : undefined}
                >
                  {cat.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {/* Mobil menü */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-[70]" id="mobile-menu">
          <button type="button" className="absolute inset-0 bg-black/40 animate-fadeIn" aria-label="Menüyü kapat" onClick={() => setMenuOpen(false)} />
          <div className="absolute right-0 top-0 h-full w-[82%] max-w-sm bg-white dark:bg-dark-bg border-l-2 border-black dark:border-white flex flex-col animate-slideUp">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-dark-border">
              <span className="font-serif font-black uppercase text-lg text-black dark:text-white">Menü</span>
              <button type="button" className="icon-btn" onClick={() => setMenuOpen(false)} aria-label="Menüyü kapat">
                <X size={22} />
              </button>
            </div>
            <div className="px-5 py-4 border-b border-gray-200 dark:border-dark-border">
              <WeatherWidget showDetails />
            </div>
            <nav aria-label="Sayfalar" className="flex flex-col font-serif">
              {PAGES.map((p) => (
                <NavLink
                  key={p.to}
                  to={p.to}
                  end={p.end}
                  className={({ isActive }) =>
                    `px-5 py-4 text-lg font-bold uppercase tracking-wider border-b border-gray-100 dark:border-gray-800 flex items-center justify-between ${
                      isActive ? 'text-black dark:text-white bg-gray-50 dark:bg-gray-900' : 'text-gray-600 dark:text-gray-400'
                    }`
                  }
                >
                  {p.label}
                  {p.to === '/kaydedilenler' && bookmarks.length > 0 && (
                    <span className="text-xs font-sans bg-black text-white dark:bg-white dark:text-black px-2 py-0.5">{bookmarks.length}</span>
                  )}
                </NavLink>
              ))}
            </nav>
            <div className="mt-auto p-5 text-xs text-gray-500 font-mono">{today}</div>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;
