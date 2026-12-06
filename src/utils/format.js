const rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat('tr-TR', { numeric: 'auto' }) : null;

/** "5 dakika önce", "dün", "3 gün önce" */
export function timeAgo(timestamp, now = Date.now()) {
  if (!timestamp) return '';
  const diffSec = Math.round((timestamp - now) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 60) return 'az önce';
  const units = [
    ['minute', 60],
    ['hour', 3600],
    ['day', 86400],
    ['week', 604800],
  ];
  if (abs >= 2592000) return formatDate(timestamp);
  let chosen = units[0];
  for (const unit of units) if (abs >= unit[1]) chosen = unit;
  const value = Math.round(diffSec / chosen[1]);
  return rtf ? rtf.format(value, chosen[0]) : formatDate(timestamp);
}

export function formatDate(timestamp, withTime = false) {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

export function formatTime(timestamp) {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

/** Sayıyı büyüklüğüne uygun hassasiyetle biçimlendirir. */
export function formatNumber(value, { maxDigits, minDigits } = {}) {
  if (value == null || Number.isNaN(value)) return '—';
  const abs = Math.abs(value);
  const digits = maxDigits ?? (abs >= 1000 ? 0 : abs >= 100 ? 2 : abs >= 1 ? 4 : 6);
  return value.toLocaleString('tr-TR', {
    maximumFractionDigits: digits,
    minimumFractionDigits: minDigits ?? Math.min(digits, abs >= 1000 ? 0 : 2),
  });
}

export function formatPercent(value, digits = 2) {
  if (value == null || Number.isNaN(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}%`;
}

/**
 * Kullanıcının yazdığı sayıyı Türkçe ve İngilizce biçimleriyle ayrıştırır:
 * "10.000" -> 10000, "1.250,50" -> 1250.5, "1,250.50" -> 1250.5, "12,5" -> 12.5, "1.5" -> 1.5
 */
export function parseLocaleNumber(input) {
  const s = String(input ?? '').replace(/\s/g, '');
  if (!s || !/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  const dots = (s.match(/\./g) || []).length;
  const commas = (s.match(/,/g) || []).length;
  let normalized;
  if (dots && commas) {
    // Sonda kalan ayraç ondalık ayracıdır
    normalized = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (commas) {
    normalized = commas > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (dots) {
    if (/^0\./.test(s) && dots === 1) normalized = s;
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) normalized = s.replace(/\./g, '');
    else normalized = dots === 1 ? s : null;
  } else {
    normalized = s;
  }
  const n = Number(normalized);
  return normalized != null && Number.isFinite(n) ? n : null;
}
