import { z } from 'zod';
import { ok, fail, handleError, rateLimit, clientIp } from '@/lib/api';
import { STAGES, type Stage } from '@/lib/types';
import { lookupParticipant } from '@/services/survey';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: { eventId: string; stage: string } }) {
  try {
    if (!STAGES.includes(params.stage as Stage)) return fail(404, 'NOT_FOUND', '問卷階段不存在');
    if (!rateLimit(`lookup:${clientIp(req)}`, 30)) return fail(429, 'RATE_LIMIT', '查詢次數過多，請稍後再試');
    const { phone } = z.object({ phone: z.string().max(20) }).parse(await req.json());
    return ok(await lookupParticipant(params.eventId, params.stage as Stage, phone));
  } catch (e) { return handleError(e); }
}
