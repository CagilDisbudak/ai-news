import { Bookmark, BookmarkCheck } from 'lucide-react';
import { usePreferences } from '../context/PreferencesContext';

export default function BookmarkButton({ item, size = 16, withLabel = false, className = '' }) {
  const { isBookmarked, toggleBookmark } = usePreferences();
  const saved = isBookmarked(item.id);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleBookmark(item);
      }}
      aria-pressed={saved}
      aria-label={saved ? 'Kaydedilenlerden çıkar' : 'Haberi kaydet'}
      title={saved ? 'Kaydedilenlerden çıkar' : 'Sonra okumak için kaydet'}
      className={`inline-flex items-center gap-1.5 transition-colors ${
        saved ? 'text-black dark:text-white' : 'text-gray-400 hover:text-black dark:hover:text-white'
      } ${className}`}
    >
      {saved ? <BookmarkCheck size={size} fill="currentColor" strokeWidth={1.5} /> : <Bookmark size={size} />}
      {withLabel && <span className="text-xs font-bold uppercase tracking-widest">{saved ? 'Kaydedildi' : 'Kaydet'}</span>}
    </button>
  );
}
