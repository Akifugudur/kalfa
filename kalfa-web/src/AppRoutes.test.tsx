import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppRoutes from './AppRoutes';
import { AuthContext } from './auth/AuthContext';
import type { AuthContextValue } from './auth/AuthContext';
import type { AuthUser, Role } from './types';

vi.mock('./api/data', () => ({
  analyticsApi: {
    dashboard: vi.fn(async (year: number, month: number) => ({
      summary: {
        year,
        month,
        total_sales: 0,
        total_expenses: 0,
        total_income: 0,
        net_profit: 0,
        sale_count: 0,
        expense_count: 0,
      },
      top_products: [],
      expense_by_category: [],
      low_stock_products: [],
    })),
  },
  productsApi: { list: vi.fn(async () => []) },
  transactionsApi: { list: vi.fn(async () => []) },
  debtsApi: { list: vi.fn(async () => []) },
  usersApi: { list: vi.fn(async () => []), create: vi.fn(), update: vi.fn() },
}));

function user(role: Role): AuthUser {
  return {
    id: `${role}-1`,
    username: role,
    full_name: role === 'owner' ? 'Ali Usta' : 'Veli Kalfa',
    role,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
  };
}

function renderAt(path: string, current: AuthUser | null) {
  const value: AuthContextValue = {
    status: 'ready',
    error: null,
    user: current,
    setupRequired: false,
    setupTokenRequired: false,
    login: vi.fn(),
    setup: vi.fn(),
    logout: vi.fn(),
    retry: vi.fn(),
  };
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

const heading = () => screen.findByRole('heading', { level: 1 });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('route guard', () => {
  it.each(['/dashboard', '/users'])('sends staff away from the owner-only page %s', async (path) => {
    renderAt(path, user('staff'));

    expect(await heading()).toHaveTextContent('Ürünler');
    const { analyticsApi, usersApi } = await import('./api/data');
    expect(analyticsApi.dashboard).not.toHaveBeenCalled();
    expect(usersApi.list).not.toHaveBeenCalled();
  });

  it('hides owner-only pages from the staff menu', async () => {
    renderAt('/products', user('staff'));
    await heading();

    const nav = within(screen.getByRole('navigation', { name: 'Ana menü' }));
    expect(nav.queryByRole('link', { name: 'Özet' })).toBeNull();
    expect(nav.queryByRole('link', { name: 'Kullanıcılar' })).toBeNull();
    expect(nav.getByRole('link', { name: 'Ürünler' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'İşlemler' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Borç & Alacak' })).toBeInTheDocument();
  });

  it('lets the owner open the dashboard and users pages', async () => {
    const { unmount } = renderAt('/dashboard', user('owner'));
    expect(await heading()).toHaveTextContent('Özet');
    expect(screen.getByRole('link', { name: 'Kullanıcılar' })).toBeInTheDocument();
    unmount();

    renderAt('/users', user('owner'));
    expect(await heading()).toHaveTextContent('Kullanıcılar');
  });

  it('sends each role to its home page', async () => {
    const { unmount } = renderAt('/', user('owner'));
    expect(await heading()).toHaveTextContent('Özet');
    unmount();

    renderAt('/', user('staff'));
    expect(await heading()).toHaveTextContent('Ürünler');
  });

  it('shows the login page when nobody is signed in', async () => {
    renderAt('/products', null);

    expect(await screen.findByRole('button', { name: 'Giriş yap' })).toBeInTheDocument();
    const { productsApi } = await import('./api/data');
    expect(productsApi.list).not.toHaveBeenCalled();
  });
});
