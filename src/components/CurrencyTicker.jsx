import { Link } from 'react-router-dom';
import { useMarket } from '../context/MarketContext';
import { formatNumber, formatPercent } from '../utils/format';

const SHORT = { 'BITCOIN': 'BTC', 'ETHEREUM': 'ETH' };

function TickerItem({ quote }) {
  const dir = quote.change == null ? 0 : quote.change > 0.005 ? 1 : quote.change < -0.005 ? -1 : 0;
  const color = dir > 0 ? 'text-hl' : dir < 0 ? 'text-down' : 'text-gray-400';
  const digits = quote.value >= 1000 ? 0 : quote.value >= 100 ? 2 : 4;
  const label = SHORT[quote.label?.toUpperCase?.()] || quote.label;

  return (
    <span className="flex items-baseline gap-2 pr-6 whitespace-nowrap">
      <span className="kicker text-[12px] text-gray-400">{label}</span>
      <span className="cond font-bold text-[17px] tabular text-white">
        {quote.unit === '$' ? '$' : ''}
        {formatNumber(quote.value, { maxDigits: digits, minDigits: Math.min(2, digits) })}
      </span>
      {quote.change != null && (
        <span className={`cond font-bold text-[13px] tabular ${color}`}>
          {dir > 0 ? '▲' : dir < 0 ? '▼' : '•'} {formatPercent(quote.change)}
        </span>
      )}
    </span>
  );
}

/** Siyah üst bardaki kesintisiz piyasa bandı (koyu zemin için tasarlandı). */
export default function CurrencyTicker({ className = '' }) {
  const { quotes, status } = useMarket();

  if (status === 'loading' && quotes.length === 0) {
    return <div className={`h-5 skeleton !bg-gray-800 ${className}`} aria-hidden="true" />;
  }
  if (quotes.length === 0) return <div className={className} />;

  return (
    <Link to="/finans" className={`block overflow-hidden ticker-wrap ${className}`} aria-label="Canlı piyasa verileri — Finans Merkezine git">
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
