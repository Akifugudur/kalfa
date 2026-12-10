import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';

function BrandHeader({ subtitle }: { subtitle: string }) {
  return (
    <div className="auth-brand">
      <span className="brand-mark brand-mark-lg" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <h1>Kalfa</h1>
      <p className="muted">{subtitle}</p>
    </div>
  );
}

function LoginForm() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Kullanıcı adı ve şifre gerekli');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login({ username: username.trim(), password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş yapılamadı');
      setBusy(false);
    }
  };

  return (
    <form className="card auth-card" onSubmit={submit} noValidate>
      <BrandHeader subtitle="Yönetim paneline giriş yapın" />
      <label className="field">
        <span>Kullanıcı adı</span>
        <input
          autoFocus
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Şifre</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Giriş yapılıyor…' : 'Giriş yap'}
      </button>
    </form>
  );
}

function SetupForm() {
  const { setup } = useAuth();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !username.trim() || !password) {
      setError('Tüm alanları doldurun');
      return;
    }
    if (password.length < 8) {
      setError('Şifre en az 8 karakter olmalı');
      return;
    }
    if (password !== password2) {
      setError('Şifreler eşleşmiyor');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await setup({ full_name: fullName.trim(), username: username.trim(), password });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kurulum tamamlanamadı');
      setBusy(false);
    }
  };

  return (
    <form className="card auth-card" onSubmit={submit} noValidate>
      <BrandHeader subtitle="İlk kurulum: mağaza sahibi hesabını oluşturun" />
      <label className="field">
        <span>Ad soyad</span>
        <input autoFocus value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </label>
      <label className="field">
        <span>Kullanıcı adı</span>
        <input
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Şifre (en az 8 karakter)</span>
        <input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Şifre (tekrar)</span>
        <input
          type="password"
          autoComplete="new-password"
          value={password2}
          onChange={(e) => setPassword2(e.target.value)}
        />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? 'Oluşturuluyor…' : 'Hesabı oluştur'}
      </button>
    </form>
  );
}

export default function LoginPage() {
  const { setupRequired } = useAuth();
  return <div className="auth-page">{setupRequired ? <SetupForm /> : <LoginForm />}</div>;
}
