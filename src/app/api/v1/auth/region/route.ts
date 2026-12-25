import { cookies } from 'next/headers';
import { z } from 'zod';
import { ok, fail, handleError, rateLimit, clientIp } from '@/lib/api';
import { REGION_COOKIE, HOURS, signSession } from '@/lib/session';
import { verifyRegionLogin } from '@/services/region-accounts';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    if (!rateLimit(`region-login:${clientIp(req)}`, 10)) return fail(429, 'RATE_LIMIT', '嘗試次數過多，請一分鐘後再試');
    const { code, pin } = z.object({ code: z.string().min(3).max(20), pin: z.string().regex(/^\d{6}$/, '核發碼為 6 位數字') }).parse(await req.json());
    const r = await verifyRegionLogin(code, pin);
    if (!r.ok) {
      await audit('anonymous', 'region.login.fail', code.toUpperCase());
      return r.reason === 'not_enabled'
        ? fail(403, 'NOT_ENABLED', '此督導區尚未開通登入，請聯繫總會取得 6 位數核發碼')
        : fail(401, 'INVALID', '督導區代號或核發碼不正確');
    }
    const b = r.region;
    const token = await signSession({ kind: 'region', sub: b.id, code: b.code, name: b.name, exp: Date.now() + 8 * HOURS });
    cookies().set(REGION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 8 * 3600 });
    await audit(b.code, 'region.login');
    return ok({ code: b.code, name: b.name });
  } catch (e) { return handleError(e); }
}

export async function DELETE() {
  cookies().delete(REGION_COOKIE);
  return ok({ loggedIn: false });
}
