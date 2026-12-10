import { useState } from 'react';
import { debtsApi } from '../api/data';
import { Empty, ErrorBox, Loading, PageHeader } from '../components/ui';
import { formatDate, formatMoney, todayIso } from '../format';
import { DEBT_TYPE_LABELS } from '../labels';
import type { DebtDirection } from '../types';
import { useApi } from '../useApi';

const TABS: Array<{ value: DebtDirection; label: string; total: string }> = [
  { value: 'they_owe', label: 'Alacaklar', total: 'Toplam alacak' },
  { value: 'i_owe', label: 'Borçlar', total: 'Toplam borç' },
];

export default function DebtsPage() {
  const [direction, setDirection] = useState<DebtDirection>('they_owe');
  const [showPaid, setShowPaid] = useState(false);

  const { data, error, loading, reload } = useApi(
    () => debtsApi.list({ direction, isPaid: showPaid ? undefined : false }),
    [direction, showPaid],
  );

  const tab = TABS.find((t) => t.value === direction)!;
  const totalRemaining = (data ?? []).reduce((sum, d) => sum + d.remaining_amount, 0);
  const today = todayIso();
  const tone = direction === 'they_owe' ? 'text-success' : 'text-danger';

  return (
    <>
      <PageHeader title="Borç & Alacak" />
      <div className="toolbar">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={direction === t.value}
              className={direction === t.value ? 'active' : undefined}
              onClick={() => setDirection(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={showPaid}
            onChange={(e) => setShowPaid(e.target.checked)}
          />
          Ödenenleri de göster
        </label>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && (
        <section className={`card${loading ? ' stale' : ''}`}>
          <div className="total-row">
            <span>{tab.total} (kalan)</span>
            <strong className={tone}>{formatMoney(totalRemaining)}</strong>
          </div>
          {data.length === 0 ? (
            <Empty>Kayıt yok</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Kişi / kurum</th>
                  <th>Tür</th>
                  <th>Vade</th>
                  <th className="num">Tutar</th>
                  <th className="num">Kalan</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => {
                  const overdue = !d.is_paid && !!d.due_date && d.due_date < today;
                  return (
                    <tr key={d.id}>
                      <td>
                        {d.person_name}
                        {d.note && <div className="muted small">{d.note}</div>}
                      </td>
                      <td>{DEBT_TYPE_LABELS[d.debt_type] ?? d.debt_type}</td>
                      <td className={overdue ? 'text-danger' : undefined}>{formatDate(d.due_date)}</td>
                      <td className="num">{formatMoney(d.amount)}</td>
                      <td className={`num ${d.is_paid ? '' : tone}`}>
                        <strong>{formatMoney(d.remaining_amount)}</strong>
                      </td>
                      <td>
                        {d.is_paid ? (
                          <span className="badge badge-success">Ödendi</span>
                        ) : overdue ? (
                          <span className="badge badge-danger">Gecikti</span>
                        ) : (
                          <span className="badge badge-neutral">Açık</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
    </>
  );
}
