import { BrowserRouter } from 'react-router-dom';
import AppRoutes from './AppRoutes';
import { AuthProvider, useAuth } from './auth/AuthContext';

function Gate() {
  const { status, error, retry } = useAuth();
  if (status === 'loading') {
    return <div className="splash">Yükleniyor…</div>;
  }
  if (status === 'error') {
    return (
      <div className="splash">
        <div className="card splash-card">
          <h2>Sunucuya ulaşılamadı</h2>
          <p className="muted">{error}</p>
          <button type="button" className="btn btn-primary" onClick={retry}>
            Tekrar dene
          </button>
        </div>
      </div>
    );
  }
  return <AppRoutes />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Gate />
      </BrowserRouter>
    </AuthProvider>
  );
}
