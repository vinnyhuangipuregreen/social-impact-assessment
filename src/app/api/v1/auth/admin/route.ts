import { cookies } from 'next/headers';
import { z } from 'zod';
import { ok, fail, handleError, rateLimit, clientIp } from '@/lib/api';
import { adminPassword } from '@/lib/auth';
import { safeEqual } from '@/lib/security';
import { ADMIN_COOKIE, HOURS, signSession } from '@/lib/session';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    if (!rateLimit(`admin-login:${clientIp(req)}`, 8)) return fail(429, 'RATE_LIMIT', '嘗試次數過多，請一分鐘後再試');
    const { password } = z.object({ password: z.string().min(1).max(200) }).parse(await req.json());
    if (!safeEqual(password, adminPassword())) {
      await audit('anonymous', 'admin.login.fail', clientIp(req));
      return fail(401, 'INVALID', '密碼錯誤');
    }
    const token = await signSession({ kind: 'admin', sub: 'admin', exp: Date.now() + 12 * HOURS });
    cookies().set(ADMIN_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 12 * 3600 });
    await audit('admin', 'admin.login', clientIp(req));
    return ok({ loggedIn: true });
  } catch (e) { return handleError(e); }
}

export async function DELETE() {
  cookies().delete(ADMIN_COOKIE);
  return ok({ loggedIn: false });
}
