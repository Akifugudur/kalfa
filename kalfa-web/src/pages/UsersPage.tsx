import { useState } from 'react';
import type { FormEvent } from 'react';
import { usersApi } from '../api/data';
import { useAuth } from '../auth/AuthContext';
import { Empty, ErrorBox, Loading, PageHeader } from '../components/ui';
import { formatDate } from '../format';
import { ROLE_LABELS } from '../labels';
import type { AuthUser, Role } from '../types';
import { useApi } from '../useApi';

function errorText(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

function CreateUserForm({ onCreated }: { onCreated: () => void }) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('staff');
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
    setBusy(true);
    setError(null);
    try {
      await usersApi.create({
        full_name: fullName.trim(),
        username: username.trim(),
        password,
        role,
      });
      setFullName('');
      setUsername('');
      setPassword('');
      setRole('staff');
      onCreated();
    } catch (err) {
      setError(errorText(err, 'Kullanıcı eklenemedi'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card form-grid" onSubmit={submit} noValidate>
      <h2>Yeni kullanıcı</h2>
      <label className="field">
        <span>Ad soyad</span>
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} />
      </label>
      <label className="field">
        <span>Kullanıcı adı</span>
        <input
          autoComplete="off"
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
        <span>Yetki</span>
        <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
          <option value="staff">{ROLE_LABELS.staff}</option>
          <option value="owner">{ROLE_LABELS.owner}</option>
        </select>
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? 'Ekleniyor…' : 'Kullanıcı ekle'}
      </button>
    </form>
  );
}

function PasswordReset({ user, onDone }: { user: AuthUser; onDone: (message: string) => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Şifre en az 8 karakter olmalı');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await usersApi.update(user.id, { password });
      onDone(`${user.full_name} için şifre değiştirildi; açık oturumları kapatıldı.`);
    } catch (err) {
      setError(errorText(err, 'Şifre değiştirilemedi'));
      setBusy(false);
    }
  };

  return (
    <form className="inline-form" onSubmit={submit} noValidate>
      <input
        type="password"
        autoComplete="new-password"
        placeholder="Yeni şifre"
        aria-label={`${user.username} için yeni şifre`}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoFocus
      />
      <button type="submit" className="btn btn-small btn-primary" disabled={busy}>
        Kaydet
      </button>
      {error && <span className="form-error small">{error}</span>}
    </form>
  );
}

export default function UsersPage() {
  const { user: me, logout } = useAuth();
  const { data, error, loading, reload } = useApi(() => usersApi.list(), []);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleActive = async (u: AuthUser) => {
    if (
      u.is_active &&
      !window.confirm(`${u.full_name} pasifleştirilsin mi? Açık oturumları kapatılır.`)
    ) {
      return;
    }
    setBusyId(u.id);
    setActionError(null);
    setNotice(null);
    try {
      await usersApi.update(u.id, { is_active: !u.is_active });
      reload();
    } catch (err) {
      setActionError(errorText(err, 'İşlem yapılamadı'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader title="Kullanıcılar" />
      {error && <ErrorBox message={error} onRetry={reload} />}
      {actionError && <ErrorBox message={actionError} />}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {loading && !data && <Loading />}

      <div className="grid-users">
        {data && (
          <section className="card">
            {data.length === 0 ? (
              <Empty>Kullanıcı yok</Empty>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ad soyad</th>
                    <th>Kullanıcı adı</th>
                    <th>Yetki</th>
                    <th>Durum</th>
                    <th>Eklenme</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.map((u) => {
                    const isMe = u.id === me?.id;
                    return (
                      <tr key={u.id} className={u.is_active ? undefined : 'row-muted'}>
                        <td>
                          {u.full_name}
                          {isMe && <span className="muted small"> (siz)</span>}
                        </td>
                        <td>{u.username}</td>
                        <td>{ROLE_LABELS[u.role]}</td>
                        <td>
                          {u.is_active ? (
                            <span className="badge badge-success">Aktif</span>
                          ) : (
                            <span className="badge badge-neutral">Pasif</span>
                          )}
                        </td>
                        <td>{formatDate(u.created_at)}</td>
                        <td className="actions">
                          {resetFor === u.id ? (
                            <PasswordReset
                              user={u}
                              onDone={(message) => {
                                setResetFor(null);
                                // The server ends every session of a user whose
                                // password changed, this one included.
                                if (isMe) void logout();
                                else setNotice(message);
                              }}
                            />
                          ) : (
                            <button
                              type="button"
                              className="btn btn-small"
                              onClick={() => {
                                setResetFor(u.id);
                                setNotice(null);
                              }}
                            >
                              Şifre sıfırla
                            </button>
                          )}
                          {!isMe && (
                            <button
                              type="button"
                              className={`btn btn-small ${u.is_active ? 'btn-danger' : ''}`}
                              disabled={busyId === u.id}
                              onClick={() => toggleActive(u)}
                            >
                              {u.is_active ? 'Pasifleştir' : 'Aktifleştir'}
                            </button>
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
        <CreateUserForm onCreated={reload} />
      </div>
    </>
  );
}
