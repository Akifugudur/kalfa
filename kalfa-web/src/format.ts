// Turkish number and date formatting for the panel.

const moneyFormat = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormat = new Intl.NumberFormat('tr-TR');

const dateFormat = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const dateTimeFormat = new Intl.DateTimeFormat('tr-TR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const MONTH_NAMES = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

/** 1234.5 → "₺1.234,50" */
export function formatMoney(amount: number): string {
  return moneyFormat.format(amount);
}

/** 12500 → "12.500" */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/**
 * Parses an API date. Date-only values ("2026-03-07") are business dates in
 * the shop's time zone: read them as local calendar dates, not UTC midnight,
 * so they never shift by a day.
 */
function parseDate(value: string): Date {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }
  return new Date(value);
}

/** "2026-03-07" → "07.03.2026" */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = parseDate(value);
  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date);
}

/** ISO timestamp → "07.03.2026 14:05" (local time) */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = parseDate(value);
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormat.format(date);
}

/** (2026, 3) → "Mart 2026" */
export function formatMonth(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** Today as "YYYY-MM-DD" in the browser's local time. */
export function todayIso(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}
