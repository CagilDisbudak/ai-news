import { Link } from 'react-router-dom';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { useMarket } from '../context/MarketContext';
import { formatNumber, formatPercent } from '../utils/format';

function TickerItem({ quote }) {
  const dir = quote.change == null ? 0 : quote.change > 0.005 ? 1 : quote.change < -0.005 ? -1 : 0;
  const Icon = dir > 0 ? TrendingUp : dir < 0 ? TrendingDown : Minus;
  const color = dir > 0 ? 'text-green-400 dark:text-green-700' : dir < 0 ? 'text-red-400 dark:text-red-600' : 'opacity-60';
  const digits = quote.value >= 1000 ? 0 : quote.value >= 100 ? 2 : 4;

  return (
    <span className="flex items-center gap-2 px-5 py-1.5 whitespace-nowrap text-xs font-mono tracking-wide">
      <span className="font-bold">{quote.label}</span>
      <span className="opacity-90 tabular">
        {quote.unit === '$' ? '$' : ''}
        {formatNumber(quote.value, { maxDigits: digits, minDigits: Math.min(2, digits) })}
        {quote.unit === '₺' ? ' ₺' : ''}
      </span>
      {quote.change != null && (
        <span className={`flex items-center gap-0.5 tabular ${color}`}>
          <Icon size={11} aria-hidden="true" />
          {formatPercent(quote.change)}
        </span>
      )}
    </span>
  );
}

export default function CurrencyTicker() {
  const { quotes, status } = useMarket();

  if (status === 'loading' && quotes.length === 0) {
    return <div className="h-[30px] bg-black dark:bg-white" aria-hidden="true" />;
  }
  if (quotes.length === 0) return null;

  return (
    <Link
      to="/finans"
      className="block bg-black text-white dark:bg-white dark:text-black overflow-hidden ticker-wrap"
      aria-label="Canlı piyasa verileri — Finans Merkezine git"
    >
      <div className="flex w-max animate-ticker">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex" aria-hidden={copy === 1}>
            {quotes.map((q) => (
              <TickerItem key={`${copy}-${q.key}`} quote={q} />
            ))}
          </div>
        ))}
      </div>
    </Link>
  );
}
