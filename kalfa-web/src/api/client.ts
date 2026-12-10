import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { API_URL } from '../config';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  notifySessionExpired,
  storeTokens,
} from '../auth/session';
import type { AuthUser, TokenResponse } from '../types';

const TIMEOUT_MS = 15_000;
const SESSION_EXPIRED = 'Oturumun süresi doldu, lütfen tekrar giriş yapın';

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
});

// Used only for /auth/refresh: no interceptors, so a failing refresh can
// never trigger another refresh.
export const refreshClient = axios.create({
  baseURL: API_URL,
  timeout: TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
});

/** The refresh token was rejected: the user has to log in again. */
export class SessionExpiredError extends Error {
  constructor(message: string = SESSION_EXPIRED) {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

/** An API error with the HTTP status (if any) and the server's message. */
export class ApiError extends Error {
  readonly status: number | undefined;

  constructor(message: string, status: number | undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function toErrorMessage(error: unknown): string {
  const err = error as AxiosError<{ detail?: unknown }> | undefined;
  if (err?.response === undefined && err?.isAxiosError) {
    return 'Sunucuya bağlanılamadı';
  }
  const detail = err?.response?.data?.detail as string | Array<{ msg?: unknown }> | undefined;
  // FastAPI validation errors come as a list: show the first message.
  if (Array.isArray(detail)) {
    return String(detail[0]?.msg ?? 'Geçersiz veri').replace(/^Value error, /, '');
  }
  if (typeof detail === 'string') return detail;
  return err?.message ?? 'Bağlantı hatası';
}

function toApiError(error: unknown): ApiError {
  return new ApiError(toErrorMessage(error), (error as AxiosError).response?.status);
}

let refreshInFlight: Promise<AuthUser> | null = null;

async function doRefresh(): Promise<AuthUser> {
  const token = getRefreshToken();
  if (!token) {
    clearTokens();
    notifySessionExpired();
    throw new SessionExpiredError();
  }
  try {
    const res = await refreshClient.post<TokenResponse>('/auth/refresh', {
      refresh_token: token,
    });
    // The old refresh token is revoked by the server: always keep the new one.
    return storeTokens(res.data);
  } catch (error) {
    const status = (error as AxiosError).response?.status;
    if (status !== undefined && status >= 400 && status < 500) {
      clearTokens();
      notifySessionExpired();
      throw new SessionExpiredError(toErrorMessage(error));
    }
    // Network error or server failure: keep the session and let the caller retry.
    throw toApiError(error);
  }
}

type LockManager = { request<T>(name: string, cb: () => Promise<T>): Promise<T> };

export const REFRESH_LOCK = 'kalfa-refresh';

/**
 * Runs fn while holding a Web Lock shared by every tab of the panel, so two
 * tabs never refresh at once. doRefresh reads the refresh token only after the
 * lock is granted: if another tab rotated it meanwhile, this tab presents the
 * new (valid) token, never one it read before waiting. Without Web Locks the
 * refresh runs unlocked, as before.
 */
function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as { locks?: LockManager }).locks
      : undefined;
  return locks ? locks.request(REFRESH_LOCK, fn) : fn();
}

/**
 * Exchanges the stored refresh token for a new token pair. Concurrent callers
 * share one request: refresh tokens are single-use, and presenting a rotated
 * token again makes the server end every session of the user.
 */
export function refreshSession(): Promise<AuthUser> {
  if (!refreshInFlight) {
    refreshInFlight = withRefreshLock(doRefresh).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

function isAuthEndpoint(url: string | undefined): boolean {
  return !!url && /^\/?auth\//.test(url);
}

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  } else {
    delete config.headers.Authorization;
  }
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    if (
      error.response?.status === 401 &&
      config &&
      !config._retried &&
      !isAuthEndpoint(config.url)
    ) {
      config._retried = true;
      const usedHeader = config.headers?.Authorization;
      const current = getAccessToken();
      // Another request may already have refreshed while this one was in
      // flight; then the new access token is enough.
      if (!current || usedHeader === `Bearer ${current}`) {
        await refreshSession();
      }
      // The request interceptor attaches the new access token.
      return apiClient(config);
    }
    return Promise.reject(toApiError(error));
  },
);
