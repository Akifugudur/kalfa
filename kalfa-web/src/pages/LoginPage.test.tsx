import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from './LoginPage';
import { AuthContext } from '../auth/AuthContext';
import type { AuthContextValue } from '../auth/AuthContext';
import { ApiError } from '../api/client';

function renderPage(overrides: Partial<AuthContextValue>) {
  const value: AuthContextValue = {
    status: 'ready',
    error: null,
    user: null,
    setupRequired: true,
    setupTokenRequired: false,
    login: vi.fn(),
    setup: vi.fn(),
    logout: vi.fn(),
    retry: vi.fn(),
    ...overrides,
  };
  render(
    <AuthContext.Provider value={value}>
      <LoginPage />
    </AuthContext.Provider>,
  );
  return value;
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillSetupForm() {
  fill('Ad soyad', 'Ali Usta');
  fill('Kullanıcı adı', 'ali');
  fill('Şifre (en az 8 karakter)', 'gizli-sifre-123');
  fill('Şifre (tekrar)', 'gizli-sifre-123');
}

describe('setup form', () => {
  it('asks for the setup token only when the server requires one', () => {
    renderPage({ setupTokenRequired: false });
    expect(screen.queryByLabelText('Kurulum anahtarı')).toBeNull();
  });

  it('sends the setup token when required', async () => {
    const setup = vi.fn(async () => {});
    renderPage({ setupTokenRequired: true, setup });

    fillSetupForm();
    fireEvent.click(screen.getByRole('button', { name: 'Hesabı oluştur' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tüm alanları doldurun');
    expect(setup).not.toHaveBeenCalled();

    fill('Kurulum anahtarı', ' anahtar-123 ');
    fireEvent.click(screen.getByRole('button', { name: 'Hesabı oluştur' }));
    await vi.waitFor(() => expect(setup).toHaveBeenCalledTimes(1));
    expect(setup).toHaveBeenCalledWith({
      full_name: 'Ali Usta',
      username: 'ali',
      password: 'gizli-sifre-123',
      setup_token: 'anahtar-123',
    });
  });

  it('switches to the login form with a message when the setup is already done', async () => {
    const setup = vi.fn(async () => {
      throw new ApiError('Kurulum zaten tamamlanmış', 409);
    });
    renderPage({ setup });

    fillSetupForm();
    fireEvent.click(screen.getByRole('button', { name: 'Hesabı oluştur' }));

    expect(await screen.findByRole('button', { name: 'Giriş yap' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Kurulum zaten tamamlanmış');
  });

  it('stays on the setup form for other errors', async () => {
    const setup = vi.fn(async () => {
      throw new ApiError('Kurulum anahtarı hatalı', 403);
    });
    renderPage({ setup });

    fillSetupForm();
    fireEvent.click(screen.getByRole('button', { name: 'Hesabı oluştur' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Kurulum anahtarı hatalı');
    expect(screen.getByRole('button', { name: 'Hesabı oluştur' })).toBeInTheDocument();
  });
});
