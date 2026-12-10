import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { authApi } from '../api/auth';
import { SessionExpiredError, refreshSession, toErrorMessage } from '../api/client';
import {
  REFRESH_TOKEN_KEY,
  forgetAccessToken,
  getRefreshToken,
  onSessionExpired,
} from './session';
import type { AuthUser, LoginPayload, SetupPayload } from '../types';

export type AuthStatusState = 'loading' | 'error' | 'ready';

export interface AuthContextValue {
  status: AuthStatusState;
  /** Set when status is 'error' (the server could not be reached). */
  error: string | null;
  user: AuthUser | null;
  /** No user exists yet: the login page shows the first-owner setup form. */
  setupRequired: boolean;
  /** The setup form must ask for the server's setup token. */
  setupTokenRequired: boolean;
  login: (data: LoginPayload) => Promise<void>;
  setup: (data: SetupPayload) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatusState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);
  const [setupTokenRequired, setSetupTokenRequired] = useState(false);

  const bootstrap = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      if (getRefreshToken()) {
        try {
          setUser(await refreshSession());
          setStatus('ready');
          return;
        } catch (e) {
          // A rejected refresh token just means "log in again"; anything
          // else (server unreachable) is shown with a retry button.
          if (!(e instanceof SessionExpiredError)) throw e;
        }
      }
      const res = await authApi.status();
      setSetupRequired(res.setup_required);
      setSetupTokenRequired(!!res.setup_token_required);
      setUser(null);
      setStatus('ready');
    } catch (e) {
      setError(e instanceof Error ? e.message : toErrorMessage(e));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(
    () =>
      onSessionExpired(() => {
        setUser(null);
        setSetupRequired(false);
      }),
    [],
  );

  // Logging out in another tab removes the shared refresh token: follow it.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === REFRESH_TOKEN_KEY && event.newValue === null) {
        forgetAccessToken();
        setUser(null);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = useCallback(async (data: LoginPayload) => {
    setUser(await authApi.login(data));
    setSetupRequired(false);
  }, []);

  const setup = useCallback(async (data: SetupPayload) => {
    setUser(await authApi.setup(data));
    setSetupRequired(false);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      error,
      user,
      setupRequired,
      setupTokenRequired,
      login,
      setup,
      logout,
      retry: () => void bootstrap(),
    }),
    [status, error, user, setupRequired, setupTokenRequired, login, setup, logout, bootstrap],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
