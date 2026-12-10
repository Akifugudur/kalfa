import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { ApiError, REFRESH_LOCK, SessionExpiredError, apiClient, refreshClient } from './client';
import { authApi } from './auth';
import {
  REFRESH_TOKEN_KEY,
  clearTokens,
  getAccessToken,
  onSessionExpired,
  storeTokens,
} from '../auth/session';
import { bodyOf, deferred, fakeAdapter, networkError, tokens } from '../test/fakeServer';
import type { FakeHandler } from '../test/fakeServer';

const originalApiAdapter = apiClient.defaults.adapter;
const originalRefreshAdapter = refreshClient.defaults.adapter;

let refreshBodies: string[];

function useServer(api: FakeHandler, refresh: FakeHandler) {
  apiClient.defaults.adapter = fakeAdapter(api) as AxiosAdapter;
  refreshClient.defaults.adapter = fakeAdapter((config) => {
    refreshBodies.push(String(bodyOf(config).refresh_token));
    return refresh(config);
  }) as AxiosAdapter;
}

/** Protected API: accepts only the given access token. */
function acceptOnly(token: string): FakeHandler {
  return (config) =>
    config.headers.Authorization === `Bearer ${token}`
      ? { status: 200, data: { url: config.url } }
      : { status: 401, data: { detail: 'Geçersiz veya süresi dolmuş oturum' } };
}

beforeEach(() => {
  refreshBodies = [];
  clearTokens();
});

afterEach(() => {
  apiClient.defaults.adapter = originalApiAdapter;
  refreshClient.defaults.adapter = originalRefreshAdapter;
});

describe('refresh on 401', () => {
  it('shares one refresh between concurrent 401s and retries each request', async () => {
    storeTokens(tokens('old', 'r1'));
    const gate = deferred<void>();
    useServer(acceptOnly('new'), async () => {
      await gate.promise;
      return { status: 200, data: tokens('new', 'r2') };
    });

    const pending = Promise.all([
      apiClient.get('/products/'),
      apiClient.get('/debts/'),
      apiClient.get('/transactions/'),
    ]);
    // Let all three fail with 401 before the refresh answers.
    await new Promise((r) => setTimeout(r, 0));
    gate.resolve();
    const results = await pending;

    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(refreshBodies).toEqual(['r1']);
    expect(getAccessToken()).toBe('new');
    // The rotated refresh token replaces the old one.
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('r2');
  });

  it('reads the refresh token from storage at refresh time', async () => {
    storeTokens(tokens('old', 'r1'));
    // Another tab rotated the token in the meantime.
    localStorage.setItem(REFRESH_TOKEN_KEY, 'r-other-tab');
    useServer(acceptOnly('new'), () => ({ status: 200, data: tokens('new', 'r3') }));

    await apiClient.get('/products/');

    expect(refreshBodies).toEqual(['r-other-tab']);
  });

  it('does not refresh when the access token changed while the request was in flight', async () => {
    storeTokens(tokens('old', 'r1'));
    let calls = 0;
    useServer(
      (config) => {
        calls += 1;
        if (calls === 1) {
          // Another request refreshed meanwhile.
          storeTokens(tokens('newer', 'r2'));
        }
        return acceptOnly('newer')(config);
      },
      () => ({ status: 200, data: tokens('x', 'y') }),
    );

    const res = await apiClient.get('/products/');

    expect(res.status).toBe(200);
    expect(calls).toBe(2);
    expect(refreshBodies).toEqual([]);
  });

  it('retries the original request at most once', async () => {
    storeTokens(tokens('old', 'r1'));
    let calls = 0;
    useServer(
      () => {
        calls += 1;
        return { status: 401, data: { detail: 'Geçersiz veya süresi dolmuş oturum' } };
      },
      () => ({ status: 200, data: tokens('new', 'r2') }),
    );

    const error = await apiClient.get('/products/').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
    expect(calls).toBe(2);
    expect(refreshBodies).toEqual(['r1']);
  });

  it('never refreshes for auth endpoints', async () => {
    storeTokens(tokens('old', 'r1'));
    useServer(
      () => ({ status: 401, data: { detail: 'Kullanıcı adı veya şifre hatalı' } }),
      () => ({ status: 200, data: tokens('new', 'r2') }),
    );

    await expect(authApi.login({ username: 'ali', password: 'yanlis-sifre' })).rejects.toThrow(
      'Kullanıcı adı veya şifre hatalı',
    );
    await expect(apiClient.get('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(refreshBodies).toEqual([]);
  });

  it('ends the session when the refresh token is rejected', async () => {
    storeTokens(tokens('old', 'r1'));
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);
    let calls = 0;
    useServer(
      () => {
        calls += 1;
        return { status: 401, data: { detail: 'Geçersiz veya süresi dolmuş oturum' } };
      },
      () => ({ status: 401, data: { detail: 'Oturumun süresi doldu, lütfen tekrar giriş yapın' } }),
    );

    const results = await Promise.allSettled([apiClient.get('/products/'), apiClient.get('/debts/')]);
    unsubscribe();

    for (const r of results) {
      expect(r.status).toBe('rejected');
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(SessionExpiredError);
    }
    expect(refreshBodies).toEqual(['r1']);
    expect(calls).toBe(2); // neither request was retried
    expect(getAccessToken()).toBeNull();
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the refresh fails with a network or server error', async () => {
    storeTokens(tokens('old', 'r1'));
    const expired = vi.fn();
    const unsubscribe = onSessionExpired(expired);
    useServer(acceptOnly('new'), networkError);

    const networkFailure = await apiClient.get('/products/').catch((e: unknown) => e);
    expect(networkFailure).toBeInstanceOf(ApiError);
    expect(networkFailure).not.toBeInstanceOf(SessionExpiredError);

    useServer(acceptOnly('new'), () => ({ status: 503, data: { detail: 'Bakımda' } }));
    await expect(apiClient.get('/products/')).rejects.toThrow('Bakımda');

    unsubscribe();
    expect(expired).not.toHaveBeenCalled();
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('r1');
  });
});

describe('refresh across tabs (Web Locks)', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'locks');
  });

  it('refreshes inside the shared lock and presents the token stored when the lock is granted', async () => {
    storeTokens(tokens('old', 'r1'));
    const granted = deferred<void>();
    const lockNames: string[] = [];
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        // Another tab holds the lock until `granted` resolves.
        request: async <T,>(name: string, cb: () => Promise<T>) => {
          lockNames.push(name);
          await granted.promise;
          return cb();
        },
      },
    });
    useServer(acceptOnly('new'), (config) =>
      bodyOf(config).refresh_token === 'r-other-tab'
        ? { status: 200, data: tokens('new', 'r3') }
        : { status: 401, data: { detail: 'Oturumun süresi doldu, lütfen tekrar giriş yapın' } },
    );

    const pending = apiClient.get('/products/');
    await new Promise((r) => setTimeout(r, 0));
    expect(lockNames).toEqual([REFRESH_LOCK]);
    expect(refreshBodies).toEqual([]); // nothing sent while waiting for the lock
    // The other tab rotates the token, then releases the lock.
    localStorage.setItem(REFRESH_TOKEN_KEY, 'r-other-tab');
    granted.resolve();

    expect((await pending).status).toBe(200);
    expect(refreshBodies).toEqual(['r-other-tab']);
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('r3');
  });
});

describe('logout', () => {
  it('refreshes first when there is no access token, then revokes the new refresh token', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'r1'); // e.g. after a reload
    const logoutBodies: string[] = [];
    useServer(
      (config) => {
        if (config.headers.Authorization !== 'Bearer new') return { status: 401 };
        logoutBodies.push(String(bodyOf(config).refresh_token));
        return { status: 204 };
      },
      () => ({ status: 200, data: tokens('new', 'r2') }),
    );

    await authApi.logout();

    expect(refreshBodies).toEqual(['r1']);
    expect(logoutBodies).toEqual(['r2']);
    expect(getAccessToken()).toBeNull();
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBeNull();
  });

  it('refreshes once and retries when the access token has expired', async () => {
    storeTokens(tokens('expired', 'r1'));
    const logoutBodies: string[] = [];
    useServer(
      (config) => {
        if (config.headers.Authorization !== 'Bearer new') return { status: 401 };
        logoutBodies.push(String(bodyOf(config).refresh_token));
        return { status: 204 };
      },
      () => ({ status: 200, data: tokens('new', 'r2') }),
    );

    await authApi.logout();

    expect(refreshBodies).toEqual(['r1']);
    expect(logoutBodies).toEqual(['r2']);
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBeNull();
  });

  it('clears the local session even when the server cannot be reached', async () => {
    storeTokens(tokens('old', 'r1'));
    useServer(networkError, networkError);

    await authApi.logout();

    expect(getAccessToken()).toBeNull();
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBeNull();
  });
});
