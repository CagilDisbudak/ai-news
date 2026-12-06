import { NavLink } from 'react-router-dom';
import { Bookmark, Bot, LineChart, Newspaper, Trophy } from 'lucide-react';
import { usePreferences } from '../context/PreferencesContext';
import { OPEN_ASSISTANT_EVENT } from '../utils/events';

const tabClass = ({ isActive }) =>
  `relative flex-1 flex flex-col items-center justify-center gap-1 h-16 text-[10px] font-semibold transition-colors ${
    isActive ? 'text-white' : 'text-gray-400 hover:text-white'
  }`;

function ActiveBar({ isActive }) {
  return isActive ? <span className="absolute top-0 inset-x-[22%] h-1 bg-hl" aria-hidden="true" /> : null;
}

/** Telefonda başparmakla erişilen ana gezinme. Asistan da burada açılır. */
export default function MobileTabBar() {
  const { bookmarks } = usePreferences();
  return (
    <nav
      aria-label="Ana gezinme"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 flex bg-black dark:bg-dark-card dark:border-t dark:border-dark-border"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <NavLink to="/" end className={tabClass}>
        {({ isActive }) => (
          <>
            <ActiveBar isActive={isActive} />
            <Newspaper size={21} strokeWidth={1.9} aria-hidden="true" />
            Haberler
          </>
        )}
      </NavLink>
      <NavLink to="/finans" className={tabClass}>
        {({ isActive }) => (
          <>
            <ActiveBar isActive={isActive} />
            <LineChart size={21} strokeWidth={1.9} aria-hidden="true" />
            Finans
          </>
        )}
      </NavLink>
      <NavLink to="/spor" className={tabClass}>
        {({ isActive }) => (
          <>
            <ActiveBar isActive={isActive} />
            <Trophy size={21} strokeWidth={1.9} aria-hidden="true" />
            Spor
          </>
        )}
      </NavLink>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT))}
        className="flex-1 flex flex-col items-center justify-center gap-1 h-16 text-[10px] font-semibold text-gray-400 hover:text-white transition-colors"
      >
        <Bot size={21} strokeWidth={1.9} aria-hidden="true" />
        Asistan
      </button>
      <NavLink to="/kaydedilenler" className={tabClass} aria-label={`Kaydedilenler (${bookmarks.length})`}>
        {({ isActive }) => (
          <>
            <ActiveBar isActive={isActive} />
            <span className="relative">
              <Bookmark size={21} strokeWidth={1.9} aria-hidden="true" />
              {bookmarks.length > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 bg-hl text-ink text-[9px] font-extrabold flex items-center justify-center">
                  {bookmarks.length > 99 ? '99+' : bookmarks.length}
                </span>
              )}
            </span>
            Kayıtlı
          </>
        )}
      </NavLink>
    </nav>
  );
}
