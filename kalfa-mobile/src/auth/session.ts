import { Platform } from 'react-native';
import type { AuthUser, TokenResponse } from '../types/api';
import { deleteRefreshToken, loadRefreshToken, saveRefreshToken } from './storage';

// Token state shared by the API client and AuthContext. Kept free of HTTP
// code so the client can import it without a cycle.

let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshTokenLoaded = false;

type ExpiredListener = () => void;
const expiredListeners = new Set<ExpiredListener>();

export function getAccessToken(): string | null {
  return accessToken;
}

export async function getRefreshToken(): Promise<string | null> {
  // On web, other tabs share localStorage and may have rotated the token
  // since we last read it. Presenting the old, revoked token would make the
  // server end every session of the user, so always read the current one.
  if (Platform.OS === 'web' || !refreshTokenLoaded) {
    refreshToken = await loadRefreshToken();
    refreshTokenLoaded = true;
  }
  return refreshToken;
}

/** Stores a fresh token pair (login, setup or refresh) and returns its user. */
export async function storeTokens(tokens: TokenResponse): Promise<AuthUser> {
  accessToken = tokens.access_token;
  refreshToken = tokens.refresh_token;
  refreshTokenLoaded = true;
  await saveRefreshToken(tokens.refresh_token);
  return tokens.user;
}

export async function clearTokens(): Promise<void> {
  accessToken = null;
  refreshToken = null;
  refreshTokenLoaded = true;
  await deleteRefreshToken();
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
