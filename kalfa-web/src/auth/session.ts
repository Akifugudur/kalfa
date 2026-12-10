import type { AuthUser, TokenResponse } from '../types';

// Token state shared by the API client and AuthContext. Kept free of HTTP
// code so the client can import it without a cycle.
//
// The access token lives only in memory. The refresh token is kept in
// localStorage so a reload keeps the user signed in.

export const REFRESH_TOKEN_KEY = 'kalfa.refreshToken';

let accessToken: string | null = null;

type ExpiredListener = () => void;
const expiredListeners = new Set<ExpiredListener>();

export function getAccessToken(): string | null {
  return accessToken;
}

/**
 * Always read from localStorage: another tab may have rotated the token since
 * this tab last used it, and presenting the old (revoked) token would make the
 * server end every session of the user.
 */
export function getRefreshToken(): string | null {
  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Stores a fresh token pair (login, setup or refresh) and returns its user. */
export function storeTokens(tokens: TokenResponse): AuthUser {
  accessToken = tokens.access_token;
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token);
  return tokens.user;
}

export function clearTokens(): void {
  accessToken = null;
  try {
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch {
    // Storage unavailable: nothing to remove.
  }
}

/** Forgets the in-memory access token only (another tab logged out). */
export function forgetAccessToken(): void {
  accessToken = null;
}

/** Called when the session can no longer be renewed (refresh rejected). */
export function onSessionExpired(listener: ExpiredListener): () => void {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}

export function notifySessionExpired(): void {
  expiredListeners.forEach((listener) => listener());
}
