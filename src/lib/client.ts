'use client';
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string; fields?: Record<string, string> } };

export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method, headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined, cache: 'no-store',
    });
    const json = await res.json().catch(() => null);
    if (!json) return { ok: false, error: { code: 'NETWORK', message: `伺服器回應異常（${res.status}）` } };
    return json as ApiResult<T>;
  } catch {
    return { ok: false, error: { code: 'NETWORK', message: '網路連線失敗，請檢查網路後再試' } };
  }
}
