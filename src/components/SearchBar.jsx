import { forwardRef } from 'react';
import { Search, X } from 'lucide-react';

const SearchBar = forwardRef(function SearchBar({ value, onChange, resultCount }, ref) {
  return (
    <div className="relative w-full">
      <label htmlFor="news-search" className="sr-only">Haberlerde ara</label>
      <div className="flex items-center border-2 border-black dark:border-white bg-transparent focus-within:shadow-[4px_4px_0_0] focus-within:shadow-black dark:focus-within:shadow-white transition-shadow">
        <Search size={18} className="ml-4 text-gray-400 flex-shrink-0" aria-hidden="true" />
        <input
          ref={ref}
          id="news-search"
          type="search"
          placeholder="Haberlerde ara…"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onChange('');
              e.currentTarget.blur();
            }
          }}
          autoComplete="off"
          enterKeyHint="search"
          className="w-full px-4 py-3 bg-transparent text-black dark:text-white placeholder-gray-400 font-editorial text-sm focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            className="mr-3 p-1 text-gray-400 hover:text-black dark:hover:text-white transition-colors"
            aria-label="Aramayı temizle"
          >
            <X size={18} />
          </button>
        ) : (
          <kbd className="hidden md:inline-block mr-3 px-1.5 py-0.5 text-[10px] font-mono border border-gray-300 dark:border-gray-700 text-gray-400" title="Aramaya odaklanmak için / tuşuna basın">
            /
          </kbd>
        )}
      </div>
      {value && (
        <p className="text-xs text-gray-500 mt-2 font-mono uppercase tracking-widest" aria-live="polite">
          “{value}” için {resultCount} sonuç
        </p>
      )}
    </div>
  );
});

export default SearchBar;
