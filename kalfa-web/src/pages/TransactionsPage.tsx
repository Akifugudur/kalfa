import { useState } from 'react';
import { transactionsApi } from '../api/data';
import { Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { formatDate, formatMoney, formatNumber } from '../format';
import { TRANSACTION_TYPE_LABELS, categoryLabel } from '../labels';
import type { Transaction, TransactionType } from '../types';
import { useApi } from '../useApi';

const PAGE_SIZE = 30;

const TYPE_OPTIONS: Array<{ value: TransactionType | ''; label: string }> = [
  { value: '', label: 'Tümü' },
  { value: 'sale', label: TRANSACTION_TYPE_LABELS.sale },
  { value: 'collection', label: TRANSACTION_TYPE_LABELS.collection },
  { value: 'other_income', label: TRANSACTION_TYPE_LABELS.other_income },
  { value: 'expense', label: TRANSACTION_TYPE_LABELS.expense },
];

function describe(t: Transaction): string {
  const parts: string[] = [];
  if (t.type === 'expense') parts.push(categoryLabel(t.category));
  if (t.type === 'sale' && t.quantity) parts.push(`${formatNumber(t.quantity)} adet`);
  if (t.related_person) parts.push(t.related_person);
  if (t.note) parts.push(t.note);
  return parts.join(' · ') || '—';
}

export default function TransactionsPage() {
  const [type, setType] = useState<TransactionType | ''>('');
  const [page, setPage] = useState(0);

  const { data, error, loading, reload } = useApi(
    () =>
      transactionsApi.list({
        type: type || undefined,
        skip: page * PAGE_SIZE,
        limit: PAGE_SIZE + 1,
      }),
    [type, page],
  );

  const rows = data?.slice(0, PAGE_SIZE) ?? [];
  const hasNext = (data?.length ?? 0) > PAGE_SIZE;

  return (
    <>
      <PageHeader title="İşlemler" />
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="İşlem türü">
          {TYPE_OPTIONS.map((o) => (
            <button
              key={o.value || 'all'}
              type="button"
              className={type === o.value ? 'active' : undefined}
              aria-pressed={type === o.value}
              onClick={() => {
                setType(o.value);
                setPage(0);
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && (
        <section className={`card${loading ? ' stale' : ''}`}>
          {rows.length === 0 ? (
            <Empty>Kayıt yok</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Tür</th>
                  <th>Açıklama</th>
                  <th>Ödeme</th>
                  <th className="num">Tutar</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id}>
                    <td>{formatDate(t.transaction_date)}</td>
                    <td>{TRANSACTION_TYPE_LABELS[t.type] ?? t.type}</td>
                    <td className="wrap">{describe(t)}</td>
                    <td>
                      {t.payment_method === 'credit' ? (
                        <span className="badge badge-warning">Veresiye</span>
                      ) : (
                        'Nakit'
                      )}
                    </td>
                    <td className={`num ${t.is_income ? 'text-success' : 'text-danger'}`}>
                      {t.is_income ? '+' : '−'}
                      {formatMoney(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Pager page={page} hasNext={hasNext} onPage={setPage} />
        </section>
      )}
    </>
  );
}
