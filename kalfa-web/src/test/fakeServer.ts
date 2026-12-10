import { AxiosError } from 'axios';
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';

export interface FakeReply {
  status: number;
  data?: unknown;
}

export type FakeHandler = (config: InternalAxiosRequestConfig) => FakeReply | Promise<FakeReply>;

/** An axios adapter that answers from `handler` and applies validateStatus like the real one. */
export function fakeAdapter(handler: FakeHandler): AxiosAdapter {
  return async (config) => {
    const reply = await handler(config);
    const response: AxiosResponse = {
      data: reply.data ?? '',
      status: reply.status,
      statusText: String(reply.status),
      headers: {},
      config,
      request: {},
    };
    const valid = config.validateStatus
      ? config.validateStatus(reply.status)
      : reply.status >= 200 && reply.status < 300;
    if (valid) return response;
    throw new AxiosError(
      `Request failed with status code ${reply.status}`,
      reply.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      {},
      response,
    );
  };
}

export function networkError(config: InternalAxiosRequestConfig): never {
  throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, {});
}

export function tokens(access: string, refresh: string) {
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: 'bearer' as const,
    expires_in: 900,
    user: {
      id: 'u1',
      username: 'ali',
      full_name: 'Ali Usta',
      role: 'owner' as const,
      is_active: true,
      created_at: '2026-01-01T00:00:00Z',
    },
  };
}

export function bodyOf(config: InternalAxiosRequestConfig): Record<string, unknown> {
  return typeof config.data === 'string' ? JSON.parse(config.data) : (config.data ?? {});
}

export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
