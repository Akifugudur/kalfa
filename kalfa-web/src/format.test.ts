import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatMoney, formatMonth, formatNumber, todayIso } from './format';

describe('formatMoney', () => {
  it('formats Turkish lira with tr-TR separators', () => {
    expect(formatMoney(1234.5)).toBe('₺1.234,50');
    expect(formatMoney(0)).toBe('₺0,00');
    expect(formatMoney(1250000)).toBe('₺1.250.000,00');
    expect(formatMoney(-75.255)).toBe('-₺75,26');
  });
});

describe('formatNumber', () => {
  it('groups thousands with dots', () => {
    expect(formatNumber(12500)).toBe('12.500');
  });
});

describe('formatDate', () => {
  it('shows business dates as day.month.year without shifting the day', () => {
    expect(formatDate('2026-03-07')).toBe('07.03.2026');
    expect(formatDate('2026-01-01')).toBe('01.01.2026');
  });

  it('handles missing or invalid values', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
    expect(formatDate('not a date')).toBe('—');
  });

  it('formats timestamps in local time', () => {
    const local = new Date(2026, 2, 7, 14, 5).toISOString();
    expect(formatDateTime(local)).toBe('07.03.2026 14:05');
  });
});

describe('formatMonth', () => {
  it('uses Turkish month names', () => {
    expect(formatMonth(2026, 1)).toBe('Ocak 2026');
    expect(formatMonth(2026, 8)).toBe('Ağustos 2026');
    expect(formatMonth(2025, 12)).toBe('Aralık 2025');
  });
});

describe('todayIso', () => {
  it('uses the local calendar date', () => {
    expect(todayIso(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
  });
});
