import axios from 'axios';
import type { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  notifySessionExpired,
  storeTokens,
} from '../auth/session';
import type { AuthUser, TokenResponse } from '../types/api';

// API adresi seçimi (öncelik sırasıyla):
// 1. EXPO_PUBLIC_API_URL ortam değişkeni, ör. http://192.168.1.42:8000/api
// 2. Web: sayfanın açıldığı makinenin 8000 portu. Dükkândaki sunucuya
//    telefondan http://<sunucu-ip>:8081 ile girilince API de oraya gider.
// 3. Android emülatör (geliştirme): 10.0.2.2
// 4. Release build without EXPO_PUBLIC_API_URL: the placeholder address of
//    the Render blueprint (render.yaml). Release builds should set the env var.
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `http://${window.location.hostname}:8000/api`;
  }

  return __DEV__ ? 'http://10.0.2.2:8000/api' : 'https://kalfa-api.onrender.com/api';
}

const BASE_URL = resolveBaseUrl();
const TIMEOUT_MS = 10_000;

const SESSION_EXPIRED = 'Oturumun süresi doldu, lütfen tekrar giriş yapın';

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Used only for /auth/refresh: no interceptors, so a failing refresh can
// never trigger another refresh.
const refreshClient = axios.create({
  baseURL: BASE_URL,
  timeout: TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

/** The refresh token was rejected: the user has to log in again. */
export class SessionExpiredError extends Error {
  constructor(message: string = SESSION_EXPIRED) {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

function toErrorMessage(error: unknown): string {
  const err = error as AxiosError<{ detail?: unknown }> | undefined;
  const detail = err?.response?.data?.detail as
    | string
    | Array<{ msg?: unknown }>
    | undefined;
  // FastAPI doğrulama hataları liste döner: ilk mesajı göster
  return Array.isArray(detail)
    ? String(detail[0]?.msg ?? 'Geçersiz veri').replace(/^Value error, /, '')
    : detail ?? err?.message ?? 'Bağlantı hatası';
}

let refreshInFlight: Promise<AuthUser> | null = null;

async function doRefresh(): Promise<AuthUser> {
  const token = await getRefreshToken();
  if (!token) {
    await clearTokens();
    notifySessionExpired();
    throw new SessionExpiredError();
  }
  try {
    const res = await refreshClient.post<TokenResponse>('/auth/refresh', {
      refresh_token: token,
    });
    // The old refresh token is revoked by the server: always keep the new one.
    return await storeTokens(res.data);
  } catch (error) {
    const status = (error as AxiosError).response?.status;
    if (status !== undefined && status >= 400 && status < 500) {
      await clearTokens();
      notifySessionExpired();
      throw new SessionExpiredError(toErrorMessage(error));
    }
    // Network error or server failure: keep the session and let the caller retry.
    throw new Error(toErrorMessage(error));
  }
}

type LockManager = { request<T>(name: string, cb: () => Promise<T>): Promise<T> };

// In the browser, several tabs share one stored refresh token. A Web Lock
// serialises their refreshes; doRefresh reads the token inside the lock, so a
// tab never presents a token that another tab has already rotated away.
function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks =
    Platform.OS === 'web' && typeof navigator !== 'undefined'
      ? (navigator as unknown as { locks?: LockManager }).locks
      : undefined;
  return locks ? locks.request('kalfa-refresh', fn) : fn();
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
      try {
        // Another request may already have refreshed while this one was in
        // flight; then the new access token is enough.
        if (!current || usedHeader === `Bearer ${current}`) {
          await refreshSession();
        }
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
      // The request interceptor attaches the new access token.
      return apiClient(config);
    }
    return Promise.reject(new Error(toErrorMessage(error)));
  }
);
