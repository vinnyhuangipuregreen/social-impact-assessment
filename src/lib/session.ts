// 以 Web Crypto 實作的簽章 Session（可同時在 Edge Middleware 與 Node 執行）

export type SessionPayload =
  | { kind: 'admin'; sub: 'admin'; exp: number }
  | { kind: 'branch'; sub: string; code: string; name: string; exp: number }
  /** 督導區團報專區：以督導區代號＋核發碼登入 */
  | { kind: 'region'; sub: string; code: string; name: string; exp: number }
  | { kind: 'participant'; sub: string; exp: number }
  /** LINE 推播連結內的邀請憑證：帶入此參加者的手機（遮罩）與身分 */
  | { kind: 'invite'; sub: string; ev: string; stage: string; exp: number };

export const ADMIN_COOKIE = 'sia_admin';
export const BRANCH_COOKIE = 'sia_branch';
export const REGION_COOKIE = 'sia_region';

const enc = new TextEncoder();

function secret(): string {
  return process.env.SESSION_SECRET || 'sia-dev-session-secret-change-me';
}

function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

async function key(): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await key(), enc.encode(body));
  return `${body}.${b64url(sig)}`;
}

export async function verifySession<K extends SessionPayload['kind']>(
  token: string | undefined | null,
  kind: K,
): Promise<Extract<SessionPayload, { kind: K }> | null> {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(), fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as SessionPayload;
    if (p.kind !== kind || p.exp < Date.now()) return null;
    return p as Extract<SessionPayload, { kind: K }>;
  } catch {
    return null;
  }
}

export const HOURS = 3600_000;
