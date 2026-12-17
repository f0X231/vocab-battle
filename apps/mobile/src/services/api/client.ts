/**
 * HTTP client บาง ๆ สำหรับ apps/server (REST) — ใช้ fetch ของ RN, มี timeout, แปลง error ให้เป็นชนิดเดียว
 * รูป error ของ server: `{ error, message, issues? }` (docs/API_SOCKET_EVENTS.md)
 */
export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'parse';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status?: number,
    /** ค่า `error` จาก server เช่น VALIDATION_ERROR */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<FetchResponseLike>;

export interface ApiClientOptions {
  baseUrl: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

export interface RequestOptions {
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  token?: string;
}

export interface ApiClient {
  readonly baseUrl: string;
  request(method: 'GET' | 'POST', path: string, opts?: RequestOptions): Promise<unknown>;
}

export const DEFAULT_TIMEOUT_MS = 6000;

export function createApiClient({ baseUrl, fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS }: ApiClientOptions): ApiClient {
  const doFetch: FetchLike = fetchImpl ?? ((url, init) => fetch(url, init));

  return {
    baseUrl,
    async request(method, path, { query, body, token } = {}) {
      const qs = Object.entries(query ?? {})
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&');
      const url = `${baseUrl}${path}${qs ? `?${qs}` : ''}`;
      const headers: Record<string, string> = { accept: 'application/json' };
      if (body !== undefined) headers['content-type'] = 'application/json';
      if (token) headers.authorization = `Bearer ${token}`;

      const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller?.abort();
      }, timeoutMs);

      let res: FetchResponseLike;
      try {
        res = await doFetch(url, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller?.signal,
        });
      } catch (err) {
        if (timedOut) throw new ApiError('timeout', `Request timed out after ${timeoutMs}ms`);
        throw new ApiError('network', err instanceof Error ? err.message : 'Network request failed');
      } finally {
        clearTimeout(timer);
      }

      const text = await res.text().catch(() => '');
      let json: unknown = null;
      if (text) {
        try {
          json = JSON.parse(text);
        } catch {
          if (res.ok) throw new ApiError('parse', 'Response is not valid JSON', res.status);
        }
      }
      if (!res.ok) {
        const e = (json ?? {}) as { error?: unknown; message?: unknown };
        throw new ApiError(
          'http',
          typeof e.message === 'string' ? e.message : `HTTP ${res.status}`,
          res.status,
          typeof e.error === 'string' ? e.error : undefined,
        );
      }
      return json;
    },
  };
}

/** ข้อความสั้นสำหรับ UI */
export function describeApiError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.kind) {
      case 'network':
        return 'ต่อ server ไม่ได้';
      case 'timeout':
        return 'server ตอบช้าเกินไป';
      case 'parse':
        return 'ข้อมูลจาก server ไม่ถูกรูปแบบ';
      case 'http':
        return `server ตอบ ${err.status}${err.code ? ` ${err.code}` : ''}`;
    }
  }
  return err instanceof Error ? err.message : 'เกิดข้อผิดพลาด';
}
