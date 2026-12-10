import { useEffect, useState } from 'react';
import { productsApi } from '../api/data';
import { Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { formatMoney, formatNumber } from '../format';
import type { ProductListItem } from '../types';
import { useApi } from '../useApi';

export const PRODUCTS_PAGE_SIZE = 25;

export function StockBadge({ product }: { product: ProductListItem }) {
  if (product.stock_quantity <= 0) return <span className="badge badge-danger">Tükendi</span>;
  if (product.is_low_stock) return <span className="badge badge-warning">Az stok</span>;
  return <span className="badge badge-success">Yeterli</span>;
}

export default function ProductsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [page, setPage] = useState(0);

  // Wait until typing pauses before searching.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // One extra row tells whether a next page exists.
  const { data, error, loading, reload } = useApi(
    () =>
      productsApi.list({
        search,
        lowStockOnly,
        skip: page * PRODUCTS_PAGE_SIZE,
        limit: PRODUCTS_PAGE_SIZE + 1,
      }),
    [search, lowStockOnly, page],
  );

  const rows = data?.slice(0, PRODUCTS_PAGE_SIZE) ?? [];
  const hasNext = (data?.length ?? 0) > PRODUCTS_PAGE_SIZE;

  return (
    <>
      <PageHeader title="Ürünler" />
      <div className="toolbar">
        <input
          type="search"
          className="input search"
          placeholder="Ürün ara…"
          aria-label="Ürün ara"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <label className="checkbox">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => {
              setLowStockOnly(e.target.checked);
              setPage(0);
            }}
          />
          Sadece azalan stok
        </label>
      </div>

      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && (
        <section className={`card${loading ? ' stale' : ''}`}>
          {rows.length === 0 ? (
            <Empty>{search || lowStockOnly ? 'Aramaya uyan ürün yok' : 'Henüz ürün yok'}</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ürün</th>
                  <th className="num">Stok</th>
                  <th>Durum</th>
                  <th className="num">Satış fiyatı</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td className="num">
                      {formatNumber(p.stock_quantity)} {p.unit}
                    </td>
                    <td>
                      <StockBadge product={p} />
                    </td>
                    <td className="num">{formatMoney(p.sale_price)}</td>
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
