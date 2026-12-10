import { apiClient, refreshSession } from './client';
import { clearTokens, getAccessToken, getRefreshToken, storeTokens } from '../auth/session';
import type { AuthStatus, AuthUser, LoginPayload, SetupPayload, TokenResponse } from '../types';

/** Returns the status so a 401 (expired access token) can be handled. */
async function postLogout(): Promise<number> {
  const token = getRefreshToken();
  if (!token) return 204;
  const res = await apiClient.post(
    '/auth/logout',
    { refresh_token: token },
    { validateStatus: (s) => s === 204 || s === 401 },
  );
  return res.status;
}

export const authApi = {
  status: async (): Promise<AuthStatus> => {
    const res = await apiClient.get<AuthStatus>('/auth/status');
    return res.data;
  },

  /** Creates the first (owner) account and signs it in. */
  setup: async (data: SetupPayload): Promise<AuthUser> => {
    const res = await apiClient.post<TokenResponse>('/auth/setup', data);
    return storeTokens(res.data);
  },

  login: async (data: LoginPayload): Promise<AuthUser> => {
    const res = await apiClient.post<TokenResponse>('/auth/login', data);
    return storeTokens(res.data);
  },

  /** Renews the session from the stored refresh token. */
  refresh: (): Promise<AuthUser> => refreshSession(),

  /** Revokes the refresh token on the server (best effort) and forgets it. */
  logout: async (): Promise<void> => {
    try {
      if (getRefreshToken()) {
        // /auth/logout needs a valid access token, and auth endpoints are
        // not refreshed automatically: renew it here, at most once.
        if (!getAccessToken()) await refreshSession();
        if ((await postLogout()) === 401) {
          await refreshSession();
          await postLogout();
        }
      }
    } catch {
      // Offline or the session is already invalid: the local session is
      // cleared anyway and the refresh token expires on its own.
    } finally {
      clearTokens();
    }
  },

  me: async (): Promise<AuthUser> => {
    const res = await apiClient.get<AuthUser>('/auth/me');
    return res.data;
  },
};
