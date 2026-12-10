import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import DashboardPage from './pages/DashboardPage';
import DebtsPage from './pages/DebtsPage';
import LoginPage from './pages/LoginPage';
import ProductsPage from './pages/ProductsPage';
import TransactionsPage from './pages/TransactionsPage';
import UsersPage from './pages/UsersPage';

/** First page after login: owners land on the dashboard, staff on products. */
export function homePath(role: string | undefined): string {
  return role === 'owner' ? '/dashboard' : '/products';
}

function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Layout />;
}

/** Owner-only pages: staff are sent to their home page instead. */
function RequireOwner() {
  const { user } = useAuth();
  if (user?.role !== 'owner') return <Navigate to={homePath(user?.role)} replace />;
  return <Outlet />;
}

/** After logging in, go back to the page that sent the user to /login. */
function AfterLogin() {
  const { user } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: unknown } | null)?.from;
  const target = typeof from === 'string' && from !== '/login' && from !== '/' ? from : homePath(user?.role);
  return <Navigate to={target} replace />;
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={homePath(user?.role)} replace />;
}

export default function AppRoutes() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <AfterLogin /> : <LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route index element={<Home />} />
        <Route element={<RequireOwner />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="users" element={<UsersPage />} />
        </Route>
        <Route path="products" element={<ProductsPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="debts" element={<DebtsPage />} />
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
