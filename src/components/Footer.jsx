import { Link } from 'react-router-dom';
import { CATEGORIES, FEEDS } from '../config/feeds';
import { useNews } from '../context/NewsContext';
import { timeAgo } from '../utils/format';

export default function Footer() {
  const { fetchedAt, items } = useNews();
  const sources = [...new Set(FEEDS.map((f) => f.sourceName))];

  return (
    <footer className="bg-white dark:bg-dark-bg border-t-4 border-black dark:border-white mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid gap-10 md:grid-cols-4">
        <div className="md:col-span-1">
          <Link to="/" className="font-serif font-black text-2xl uppercase text-black dark:text-white">
            The AI News
          </Link>
          <p className="mt-3 text-sm font-editorial text-gray-600 dark:text-gray-400 leading-relaxed">
            Bilgi prestijdir. Güvenilir kaynaklardan derlenen haberler, yapay zeka destekli özet ve analizlerle.
          </p>
          {fetchedAt && (
            <p className="mt-4 text-[11px] font-mono uppercase tracking-widest text-gray-500">
              {items.length} haber · {timeAgo(fetchedAt)} güncellendi
            </p>
          )}
        </div>

        <nav aria-label="Alt bilgi kategorileri">
          <h2 className="text-xs font-bold uppercase tracking-widest text-black dark:text-white mb-3">Kategoriler</h2>
          <ul className="grid grid-cols-2 gap-y-2 text-sm text-gray-600 dark:text-gray-400">
            {CATEGORIES.filter((c) => c.key !== 'all').map((c) => (
              <li key={c.key}>
                <Link to={`/?kategori=${encodeURIComponent(c.key)}`} className="hover:text-black dark:hover:text-white hover:underline underline-offset-2">
                  {c.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Alt bilgi sayfaları">
          <h2 className="text-xs font-bold uppercase tracking-widest text-black dark:text-white mb-3">Bölümler</h2>
          <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
            <li><Link to="/finans" className="hover:text-black dark:hover:text-white hover:underline underline-offset-2">Finans Merkezi</Link></li>
            <li><Link to="/spor" className="hover:text-black dark:hover:text-white hover:underline underline-offset-2">Spor Merkezi</Link></li>
            <li><Link to="/kaydedilenler" className="hover:text-black dark:hover:text-white hover:underline underline-offset-2">Kaydedilenler</Link></li>
          </ul>
        </nav>

        <div>
          <h2 className="text-xs font-bold uppercase tracking-widest text-black dark:text-white mb-3">Kaynaklar</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{sources.join(' · ')}</p>
          <p className="mt-3 text-[11px] text-gray-500 leading-relaxed">
            Piyasa: ExchangeRate-API, Frankfurter (ECB), CoinGecko, Gold-API · Spor: ESPN · Hava: Open-Meteo
          </p>
        </div>
      </div>
      <div className="border-t border-gray-200 dark:border-dark-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row gap-2 justify-between text-[11px] text-gray-500">
          <span>&copy; {new Date().getFullYear()} The AI News. Haber içerikleri ilgili yayıncıların sorumluluğundadır.</span>
          <span>Finansal veriler ve tahminler bilgi amaçlıdır, yatırım tavsiyesi değildir.</span>
        </div>
      </div>
    </footer>
  );
}
