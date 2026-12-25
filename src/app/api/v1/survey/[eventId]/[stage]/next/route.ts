import { z } from 'zod';
import { ok, fail, handleError, rateLimit, clientIp } from '@/lib/api';
import { STAGES, type Stage } from '@/lib/types';
import { pushNextForReturning } from '@/services/survey';

export const dynamic = 'force-dynamic';

/** 已填寫過此階段：推播下一個要填的問卷到參加者的 LINE */
export async function POST(req: Request, { params }: { params: { eventId: string; stage: string } }) {
  try {
    if (!STAGES.includes(params.stage as Stage)) return fail(404, 'NOT_FOUND', '問卷階段不存在');
    if (!rateLimit(`next:${clientIp(req)}`, 10)) return fail(429, 'RATE_LIMIT', '操作次數過多，請稍後再試');
    const body = z.object({ phone: z.string().max(20).optional(), invite: z.string().max(600).optional() }).parse(await req.json());
    return ok(await pushNextForReturning(params.eventId, params.stage as Stage, body));
  } catch (e) { return handleError(e); }
}
