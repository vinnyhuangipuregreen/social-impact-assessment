import { ok, fail, handleError } from '@/lib/api';
import { safeEqual } from '@/lib/security';
import { dispatchDue } from '@/services/notifications';

export const dynamic = 'force-dynamic';

/** Vercel Cron 每日呼叫：發送已到期的 T1~T3 推播 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization') ?? '';
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return fail(401, 'UNAUTHORIZED', 'invalid cron secret');
  try { return ok(await dispatchDue({ actor: 'cron' })); } catch (e) { return handleError(e); }
}
