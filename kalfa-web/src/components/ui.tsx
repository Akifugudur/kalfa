import type { ReactNode } from 'react';

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-box" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-small" onClick={onRetry}>
          Tekrar dene
        </button>
      )}
    </div>
  );
}

export function Loading() {
  return <div className="loading">Yükleniyor…</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Pager({
  page,
  hasNext,
  onPage,
}: {
  page: number;
  hasNext: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <nav className="pager" aria-label="Sayfalama">
      <button type="button" className="btn" disabled={page === 0} onClick={() => onPage(page - 1)}>
        ‹ Önceki
      </button>
      <span className="pager-page">Sayfa {page + 1}</span>
      <button type="button" className="btn" disabled={!hasNext} onClick={() => onPage(page + 1)}>
        Sonraki ›
      </button>
    </nav>
  );
}
