import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, Moon, Search, Shield, ShieldOff, Sun, X } from 'lucide-react';
import Wordmark from './Wordmark';
import CurrencyTicker from './CurrencyTicker';
import { CATEGORIES } from '../config/feeds';
import { usePreferences } from '../context/PreferencesContext';

const categoryHref = (key) => (key === 'all' ? '/' : `/?kategori=${encodeURIComponent(key)}`);

/**
 * Tek arama kutusu: yazılanlar ana sayfanın `q` parametresine işlenir
 * (başka sayfadaysanız ana sayfaya geçilir). Ana sayfa sonuçları URL'den okur.
 */
function useSearchBox() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isHome = location.pathname === '/';
  const urlQuery = isHome ? searchParams.get('q') || '' : '';

  const [query, setQuery] = useState(urlQuery);
  const lastPushed = useRef(urlQuery);

  // URL dışarıdan değişirse (etiket tıklaması, geri tuşu) kutuyu güncelle
  useEffect(() => {
    if (urlQuery !== lastPushed.current) {
      lastPushed.current = urlQuery;
      setQuery(urlQuery);
    }
  }, [urlQuery]);

  // Yazdıkça gecikmeli olarak URL'e yaz (kırpılmış değerle: sondaki boşluk silinmesin)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === lastPushed.current) return undefined;
    const t = setTimeout(() => {
      lastPushed.current = trimmed;
      const next = new URLSearchParams(isHome ? searchParams : undefined);
      if (trimmed) next.set('q', trimmed);
      else next.delete('q');
      const qs = next.toString();
      navigate(qs ? `/?${qs}` : '/', { replace: isHome });
    }, 300);
    return () => clearTimeout(t);
  }, [query, isHome, searchParams, navigate]);

  return { query, setQuery };
}

function SearchInput({ inputRef, query, setQuery, onEscape, className = '', autoFocus = false }) {
  return (
    <label className={`flex items-center gap-2 h-10 px-3 bg-gray-100 dark:bg-gray-800 cursor-text focus-within:shadow-[4px_4px_0_0] focus-within:shadow-hl transition-shadow ${className}`}>
      <Search size={16} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />
      <span className="sr-only">Haberlerde ara</span>
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setQuery('');
            onEscape?.();
            e.currentTarget.blur();
          }
        }}
        placeholder="Ara…"
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={autoFocus}
        className="flex-1 min-w-0 bg-transparent text-sm font-medium text-black dark:text-white placeholder-gray-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {query ? (
        <button type="button" onClick={() => setQuery('')} className="p-1 -mr-1 text-gray-500 hover:text-black dark:hover:text-white" aria-label="Aramayı temizle">
          <X size={15} />
        </button>
      ) : (
        <kbd className="hidden lg:inline-block text-[11px] font-bold px-1.5 py-0.5 bg-paper dark:bg-dark-bg text-gray-600 dark:text-gray-400" title="Aramaya odaklanmak için / tuşuna basın">
          /
        </kbd>
      )}
    </label>
  );
}

const Navbar = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { theme, toggleTheme, shield, toggleShield, bookmarks } = usePreferences();
  const { query, setQuery } = useSearchBox();
  const [mobileSearch, setMobileSearch] = useState(false);
  const desktopInput = useRef(null);

  const isHome = location.pathname === '/';
  const activeCategory = isHome ? searchParams.get('kategori') || 'all' : null;

  // "/" kısayolu: aramaya odaklan
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      if (el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || el?.isContentEditable) return;
      e.preventDefault();
      if (window.matchMedia('(min-width: 1024px)').matches) desktopInput.current?.focus();
      else setMobileSearch(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const iconBtn = 'inline-flex items-center justify-center w-11 h-11 text-white hover:bg-white/10 transition-colors relative';
  const sectionLink = ({ isActive }) => `filter-btn !text-black dark:!text-white ${isActive ? 'active' : ''}`;

  return (
    <>
      <header className="bg-black text-white dark:bg-dark-card dark:border-b dark:border-dark-border">
        <div className="wrap flex items-center gap-4 lg:gap-7 h-14 lg:h-16">
          <Link to="/" className="shrink-0" aria-label="The AI News ana sayfa">
            <Wordmark />
          </Link>

          <CurrencyTicker className="hidden lg:block flex-1 min-w-0 pl-6 border-l border-gray-700" />
          <div className="flex-1 lg:hidden" />

          <div className="flex items-center shrink-0 -mr-2">
            <button
              type="button"
              onClick={() => setMobileSearch((v) => !v)}
              className={`${iconBtn} lg:hidden`}
              aria-expanded={mobileSearch}
              aria-controls="mobile-search"
              aria-label={mobileSearch ? 'Aramayı kapat' : 'Ara'}
            >
              {mobileSearch ? <X size={20} /> : <Search size={20} />}
            </button>
            <Link to="/kaydedilenler" className={`${iconBtn} hidden lg:inline-flex`} aria-label={`Kaydedilenler (${bookmarks.length})`} title="Kaydedilenler">
              <Bookmark size={19} strokeWidth={1.8} />
              {bookmarks.length > 0 && (
                <span className="absolute top-2 right-1.5 min-w-[16px] h-4 px-1 bg-hl text-ink text-[10px] font-extrabold flex items-center justify-center">
                  {bookmarks.length > 99 ? '99+' : bookmarks.length}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={toggleShield}
              aria-pressed={shield}
              className={`${iconBtn} ${shield ? '' : '!text-gray-500'}`}
              title={shield ? 'Clickbait Kalkanı açık: abartılı başlıklar sadeleştiriliyor' : 'Clickbait Kalkanı kapalı'}
              aria-label="Clickbait Kalkanı"
            >
              {shield ? <Shield size={19} strokeWidth={1.8} fill="currentColor" fillOpacity={0.15} /> : <ShieldOff size={19} strokeWidth={1.8} />}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className={iconBtn}
              aria-label={theme === 'dark' ? 'Aydınlık temaya geç' : 'Karanlık temaya geç'}
              title={theme === 'dark' ? 'Aydınlık tema' : 'Karanlık tema'}
            >
              {theme === 'dark' ? <Sun size={19} strokeWidth={1.8} /> : <Moon size={19} strokeWidth={1.8} />}
            </button>
          </div>
        </div>
        {mobileSearch && (
          <div id="mobile-search" className="lg:hidden wrap pb-3 animate-fadeIn">
            <SearchInput query={query} setQuery={setQuery} onEscape={() => setMobileSearch(false)} autoFocus className="!bg-gray-800 text-white" />
          </div>
        )}
      </header>

      {/* Yapışkan kategori çubuğu */}
      <div className="sticky top-0 z-40 bg-paper/95 dark:bg-dark-bg/95 backdrop-blur border-b-2 border-black dark:border-gray-200 transition-colors">
        <div className="wrap flex items-center justify-between gap-4">
          <nav aria-label="Kategoriler" className="min-w-0 -ml-3">
            <ul className="flex overflow-x-auto no-scrollbar py-2">
              {CATEGORIES.map((cat) => (
                <li key={cat.key}>
                  <Link
                    to={categoryHref(cat.key)}
                    className={`filter-btn block ${activeCategory === cat.key ? 'active' : ''}`}
                    aria-current={activeCategory === cat.key ? 'page' : undefined}
                  >
                    <span>{cat.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="hidden lg:flex items-center gap-1 shrink-0">
            <NavLink to="/finans" className={sectionLink}>
              <span>Finans</span>
            </NavLink>
            <NavLink to="/spor" className={sectionLink}>
              <span>Spor</span>
            </NavLink>
            <SearchInput inputRef={desktopInput} query={query} setQuery={setQuery} className="w-48 ml-2" />
          </div>
        </div>
      </div>
    </>
  );
};

export default Navbar;
