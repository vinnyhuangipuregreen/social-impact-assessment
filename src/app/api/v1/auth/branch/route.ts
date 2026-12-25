import { cookies } from 'next/headers';
import { z } from 'zod';
import { ok, fail, handleError, rateLimit, clientIp } from '@/lib/api';
import { BRANCH_COOKIE, HOURS, signSession } from '@/lib/session';
import { verifyBranchLogin } from '@/services/branches';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    if (!rateLimit(`branch-login:${clientIp(req)}`, 10)) return fail(429, 'RATE_LIMIT', '嘗試次數過多，請一分鐘後再試');
    const { code, pin } = z.object({ code: z.string().min(3).max(20), pin: z.string().regex(/^\d{6}$/, '核發碼為 6 位數字') }).parse(await req.json());
    const r = await verifyBranchLogin(code, pin);
    if (!r.ok) {
      await audit('anonymous', 'branch.login.fail', code.toUpperCase());
      return r.reason === 'not_enabled'
        ? fail(403, 'NOT_ENABLED', '此分會尚未開通登入，請聯繫總會取得 6 位數核發碼')
        : fail(401, 'INVALID', '分會代碼或核發碼不正確');
    }
    const b = r.branch;
    const token = await signSession({ kind: 'branch', sub: b.id, code: b.code, name: b.name, exp: Date.now() + 8 * HOURS });
    cookies().set(BRANCH_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 8 * 3600 });
    await audit(b.code, 'branch.login');
    return ok({ code: b.code, name: b.name });
  } catch (e) { return handleError(e); }
}

export async function DELETE() {
  cookies().delete(BRANCH_COOKIE);
  return ok({ loggedIn: false });
}
