import type { DebtType, Role, TransactionType } from './types';

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Dükkan sahibi',
  staff: 'Personel',
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  sale: 'Satış',
  collection: 'Tahsilat',
  expense: 'Gider',
  other_income: 'Diğer gelir',
};

export const CATEGORY_LABELS: Record<string, string> = {
  credit_card: 'Kredi Kartı',
  food: 'Yemek',
  rent: 'Kira',
  bills: 'Faturalar',
  salary: 'Maaş',
  material: 'Malzeme',
  other: 'Diğer',
};

export const DEBT_TYPE_LABELS: Record<DebtType, string> = {
  person: 'Kişi',
  credit_card: 'Kredi kartı',
  supplier: 'Tedarikçi',
  other: 'Diğer',
};

export function categoryLabel(category: string | null | undefined): string {
  if (!category) return '—';
  return CATEGORY_LABELS[category] ?? category;
}
