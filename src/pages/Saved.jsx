import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Trash2 } from 'lucide-react';
import NewsCard from '../components/NewsCard';
import PageHeader from '../components/PageHeader';
import { usePreferences } from '../context/PreferencesContext';
import useDocumentTitle from '../hooks/useDocumentTitle';

export default function Saved() {
  useDocumentTitle('Kaydedilenler');
  const { bookmarks, clearBookmarks } = usePreferences();
  const [confirming, setConfirming] = useState(false);

  return (
    <div>
      <PageHeader
        title="Kaydedilenler"
        subtitle="Sonra okumak için ayırdığınız haberler. Bu cihazda saklanır."
        right={
          bookmarks.length > 0 &&
          (confirming ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-gray-500">Tümü silinsin mi?</span>
              <button type="button" className="btn-primary !bg-accent-600 !text-white !py-1.5" onClick={() => { clearBookmarks(); setConfirming(false); }}>
                Evet, sil
              </button>
              <button type="button" className="btn-outline !py-1.5" onClick={() => setConfirming(false)}>Vazgeç</button>
            </div>
          ) : (
            <button type="button" className="btn-outline !py-1.5" onClick={() => setConfirming(true)}>
              <Trash2 size={13} /> Tümünü temizle
            </button>
          ))
        }
      />

      {bookmarks.length === 0 ? (
        <div className="py-20 flex flex-col items-center text-center max-w-md mx-auto">
          <Bookmark size={40} className="mb-4 text-gray-300 dark:text-gray-600" />
          <h2 className="text-2xl font-serif font-bold text-black dark:text-white mb-2">Henüz kayıtlı haber yok</h2>
          <p className="font-editorial text-gray-600 dark:text-gray-400 mb-8">
            Haber kartlarındaki <Bookmark size={14} className="inline -mt-0.5" /> simgesine dokunarak haberleri buraya ekleyebilirsiniz.
            Kaydedilen haberler, kaynak akışından düştükten sonra da okunabilir.
          </p>
          <Link to="/" className="btn-primary">Haberlere göz at</Link>
        </div>
      ) : (
        <>
          <p className="text-xs font-mono uppercase tracking-widest text-gray-500 mb-8">{bookmarks.length} kayıtlı haber</p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
            {bookmarks.map((item) => (
              <NewsCard key={item.id} item={item} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
