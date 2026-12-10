import { useState } from 'react';
import { analyticsApi } from '../api/data';
import { Empty, ErrorBox, Loading, PageHeader } from '../components/ui';
import { formatMoney, formatMonth, formatNumber } from '../format';
import { categoryLabel } from '../labels';
import { useApi } from '../useApi';

interface YearMonth {
  year: number;
  month: number;
}

function currentMonth(): YearMonth {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function shift({ year, month }: YearMonth, delta: number): YearMonth {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

function StatCard({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: string;
  tone?: 'success' | 'danger' | 'dark';
  hint?: string;
}) {
  return (
    <div className={`stat-card${tone ? ` stat-${tone}` : ''}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

export default function DashboardPage() {
  const [period, setPeriod] = useState<YearMonth>(currentMonth);
  const { data, error, loading, reload } = useApi(
    () => analyticsApi.dashboard(period.year, period.month),
    [period.year, period.month],
  );

  const now = currentMonth();
  const isCurrent = period.year === now.year && period.month === now.month;
  const maxExpense = Math.max(0, ...(data?.expense_by_category.map((c) => c.total_amount) ?? []));

  return (
    <>
      <PageHeader title="Özet">
        <div className="month-nav">
          <button
            type="button"
            className="btn"
            aria-label="Önceki ay"
            onClick={() => setPeriod((p) => shift(p, -1))}
          >
            ‹
          </button>
          <span className="month-label">{formatMonth(period.year, period.month)}</span>
          <button
            type="button"
            className="btn"
            aria-label="Sonraki ay"
            disabled={isCurrent}
            onClick={() => setPeriod((p) => shift(p, 1))}
          >
            ›
          </button>
        </div>
      </PageHeader>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && (
        <div className={loading ? 'stale' : undefined}>
          <section className="stats">
            <StatCard
              label="Net kâr"
              value={formatMoney(data.summary.net_profit)}
              tone="dark"
              hint="Satış kârı − giderler"
            />
            <StatCard
              label="Gelir"
              value={formatMoney(data.summary.total_income)}
              tone="success"
              hint={`Satış: ${formatMoney(data.summary.total_sales)} · ${formatNumber(data.summary.sale_count)} satış`}
            />
            <StatCard
              label="Gider"
              value={formatMoney(data.summary.total_expenses)}
              tone="danger"
              hint={`${formatNumber(data.summary.expense_count)} gider kaydı`}
            />
          </section>

          <div className="grid-2">
            <section className="card">
              <h2>En çok satan ürünler</h2>
              {data.top_products.length === 0 ? (
                <Empty>Bu ay satış yok</Empty>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Ürün</th>
                      <th className="num">Adet</th>
                      <th className="num">Ciro</th>
                      <th className="num">Kâr</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.top_products.map((p) => (
                      <tr key={p.product_id}>
                        <td>{p.product_name}</td>
                        <td className="num">{formatNumber(p.total_quantity)}</td>
                        <td className="num">{formatMoney(p.total_revenue)}</td>
                        <td className="num text-success">{formatMoney(p.total_profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="card">
              <h2>Kategoriye göre giderler</h2>
              {data.expense_by_category.length === 0 ? (
                <Empty>Bu ay gider yok</Empty>
              ) : (
                <ul className="bars">
                  {data.expense_by_category.map((c) => (
                    <li key={c.category}>
                      <div className="bar-meta">
                        <span>{categoryLabel(c.category)}</span>
                        <strong>{formatMoney(c.total_amount)}</strong>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{
                            width: `${maxExpense > 0 ? Math.max((c.total_amount / maxExpense) * 100, 3) : 3}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="card">
            <h2>Stoğu azalan ürünler</h2>
            {data.low_stock_products.length === 0 ? (
              <Empty>Stoğu azalan ürün yok</Empty>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ürün</th>
                    <th className="num">Stok</th>
                    <th className="num">Uyarı sınırı</th>
                  </tr>
                </thead>
                <tbody>
                  {data.low_stock_products.map((p) => (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td className="num">
                        <span className={`badge ${p.stock_quantity === 0 ? 'badge-danger' : 'badge-warning'}`}>
                          {formatNumber(p.stock_quantity)} {p.unit}
                        </span>
                      </td>
                      <td className="num">
                        {formatNumber(p.low_stock_threshold)} {p.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </>
  );
}
