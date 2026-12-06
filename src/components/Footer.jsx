import { Link } from 'react-router-dom';
import Wordmark from './Wordmark';
import { CATEGORIES, FEEDS } from '../config/feeds';
import { useNews } from '../context/NewsContext';
import { timeAgo } from '../utils/format';

export default function Footer() {
  const { fetchedAt, items } = useNews();
  const sources = [...new Set(FEEDS.map((f) => f.sourceName))];
  const link = 'text-gray-200 hover:text-hl transition-colors';

  return (
    <footer className="bg-black text-gray-400 dark:bg-dark-card border-t border-gray-800 dark:border-dark-border mt-auto">
      <div className="wrap pt-12 pb-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-gray-700">
          <Link to="/" className="text-white" aria-label="The AI News ana sayfa">
            <Wordmark size="xl" />
          </Link>
          <p className="max-w-sm font-serif text-lg leading-snug text-gray-300">
            Güvenilir kaynaklardan derlenen haberler, yapay zeka destekli özet ve analizlerle.
          </p>
        </div>

        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4 py-10">
          <nav aria-label="Alt bilgi kategorileri">
            <h2 className="kicker text-white mb-4">Kategoriler</h2>
            <ul className="grid grid-cols-2 gap-y-2.5 text-sm">
              {CATEGORIES.filter((c) => c.key !== 'all').map((c) => (
                <li key={c.key}>
                  <Link to={`/?kategori=${encodeURIComponent(c.key)}`} className={link}>
                    {c.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Alt bilgi bölümleri">
            <h2 className="kicker text-white mb-4">Bölümler</h2>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/finans" className={link}>Finans Merkezi</Link></li>
              <li><Link to="/spor" className={link}>Spor Merkezi</Link></li>
              <li><Link to="/kaydedilenler" className={link}>Kaydedilenler</Link></li>
            </ul>
          </nav>

          <div className="lg:col-span-2">
            <h2 className="kicker text-white mb-4">Kaynaklar</h2>
            <p className="text-sm leading-relaxed text-gray-300">{sources.join(' · ')}</p>
            <p className="mt-3 text-xs leading-relaxed">
              Piyasa: ExchangeRate-API, Frankfurter (ECB), CoinGecko, Gold-API · Spor: ESPN · Hava: Open-Meteo
            </p>
            {fetchedAt && (
              <p className="mt-4 kicker text-[12px] text-hl">
                {items.length} haber · {timeAgo(fetchedAt)} güncellendi
              </p>
            )}
          </div>
        </div>

        <div className="pt-6 border-t border-gray-700 flex flex-col sm:flex-row gap-2 justify-between text-xs">
          <span>&copy; {new Date().getFullYear()} The AI News. Haber içerikleri ilgili yayıncıların sorumluluğundadır.</span>
          <span>Finansal veriler ve tahminler bilgi amaçlıdır, yatırım tavsiyesi değildir.</span>
        </div>
      </div>
    </footer>
  );
}
