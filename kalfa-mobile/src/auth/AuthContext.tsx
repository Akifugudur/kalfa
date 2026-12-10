import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { authApi } from '../api/auth';
import { SessionExpiredError } from '../api/client';
import { clearTokens, getRefreshToken, onSessionExpired } from './session';
import type { AuthUser, LoginPayload, SetupPayload } from '../types/api';

export type AuthStatus = 'loading' | 'setup' | 'signedOut' | 'signedIn';

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  isOwner: boolean;
  /** Set when the start-up check could not reach the server. */
  startupError: string | null;
  /** The setup screen must ask for the server's setup token. */
  setupTokenRequired: boolean;
  retryStartup: () => void;
  login: (data: LoginPayload) => Promise<void>;
  setup: (data: SetupPayload) => Promise<void>;
  logout: () => Promise<void>;
  /** Replaces the signed-in user's data (e.g. after editing it). */
  updateUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [startupError, setStartupError] = useState<string | null>(null);
  const [setupTokenRequired, setSetupTokenRequired] = useState(false);
  const mounted = useRef(true);

  const signOutLocally = useCallback(() => {
    if (!mounted.current) return;
    setUser(null);
    setStatus('signedOut');
  }, []);

  const bootstrap = useCallback(async () => {
    setStatus('loading');
    setStartupError(null);
    try {
      const { setup_required, setup_token_required } = await authApi.status();
      if (mounted.current) setSetupTokenRequired(!!setup_token_required);
      if (setup_required) {
        // A token left from an earlier database is useless now.
        await clearTokens();
        if (mounted.current) {
          setUser(null);
          setStatus('setup');
        }
        return;
      }
      if (!(await getRefreshToken())) {
        signOutLocally();
        return;
      }
      const me = await authApi.refresh();
      if (mounted.current) {
        setUser(me);
        setStatus('signedIn');
      }
    } catch (e: unknown) {
      if (e instanceof SessionExpiredError) {
        signOutLocally();
        return;
      }
      // Server unreachable: stay on the splash screen and offer a retry.
      if (mounted.current) {
        setStartupError(e instanceof Error ? e.message : 'Bağlantı hatası');
      }
    }
  }, [signOutLocally]);

  useEffect(() => {
    mounted.current = true;
    bootstrap();
    const unsubscribe = onSessionExpired(signOutLocally);
    return () => {
      mounted.current = false;
      unsubscribe();
    };
  }, [bootstrap, signOutLocally]);

  const login = useCallback(async (data: LoginPayload) => {
    const me = await authApi.login(data);
    setUser(me);
    setStatus('signedIn');
  }, []);

  const setup = useCallback(async (data: SetupPayload) => {
    const me = await authApi.setup(data);
    setUser(me);
    setStatus('signedIn');
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    signOutLocally();
  }, [signOutLocally]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isOwner: user?.role === 'owner',
      startupError,
      setupTokenRequired,
      retryStartup: bootstrap,
      login,
      setup,
      logout,
      updateUser: setUser,
    }),
    [user, status, startupError, setupTokenRequired, bootstrap, login, setup, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
