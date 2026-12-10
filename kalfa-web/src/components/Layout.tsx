import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ROLE_LABELS } from '../labels';

interface NavItem {
  to: string;
  label: string;
  ownerOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Özet', ownerOnly: true },
  { to: '/products', label: 'Ürünler' },
  { to: '/transactions', label: 'İşlemler' },
  { to: '/debts', label: 'Borç & Alacak' },
  { to: '/users', label: 'Kullanıcılar', ownerOnly: true },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const isOwner = user?.role === 'owner';

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="brand-name">Kalfa</span>
        </div>
        <nav className="nav" aria-label="Ana menü">
          {NAV_ITEMS.filter((item) => isOwner || !item.ownerOnly).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          {user && (
            <div className="current-user">
              <strong>{user.full_name}</strong>
              <span>{ROLE_LABELS[user.role]}</span>
            </div>
          )}
          <button
            type="button"
            className="btn btn-on-dark"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? 'Çıkış yapılıyor…' : 'Çıkış yap'}
          </button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
