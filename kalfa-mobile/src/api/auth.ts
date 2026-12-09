import { apiClient, refreshSession } from './client';
import { clearTokens, getRefreshToken, storeTokens } from '../auth/session';
import type {
  AuthStatus,
  AuthUser,
  LoginPayload,
  SetupPayload,
  TokenResponse,
} from '../types/api';

export const authApi = {
  status: async () => {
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
    const token = await getRefreshToken();
    try {
      if (token) await apiClient.post('/auth/logout', { refresh_token: token });
    } catch {
      // Offline or the access token already expired: the local session is
      // cleared anyway and the refresh token expires on its own.
    } finally {
      await clearTokens();
    }
  },

  me: async () => {
    const res = await apiClient.get<AuthUser>('/auth/me');
    return res.data;
  },
};
