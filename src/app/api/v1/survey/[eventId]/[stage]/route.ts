import { ok, fail, handleError, rateLimit, clientIp } from '@/lib/api';
import { submitZ } from '@/lib/validation';
import { STAGES, type Stage } from '@/lib/types';
import { getSurveyForm, submitSurvey } from '@/services/survey';

export const dynamic = 'force-dynamic';

type Ctx = { params: { eventId: string; stage: string } };

export async function GET(_req: Request, { params }: Ctx) {
  try {
    if (!STAGES.includes(params.stage as Stage)) return fail(404, 'NOT_FOUND', '問卷階段不存在');
    const form = await getSurveyForm(params.eventId, params.stage as Stage);
    return form ? ok(form) : fail(404, 'NOT_FOUND', '找不到這個活動');
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    if (!STAGES.includes(params.stage as Stage)) return fail(404, 'NOT_FOUND', '問卷階段不存在');
    if (!rateLimit(`submit:${clientIp(req)}`, 30)) return fail(429, 'RATE_LIMIT', '送出次數過多，請稍後再試');
    const body = submitZ.parse(await req.json());
    if (params.stage === 'T0' && !body.consent) return fail(422, 'CONSENT', '請勾選同意個資蒐集聲明', { consent: '請勾選同意' });
    return ok(await submitSurvey(params.eventId, params.stage as Stage, {
      phone: body.phone, invite: body.invite, changeIdentity: body.change_identity, name: body.name, role: body.role, is_fgs: body.is_fgs,
      supervisor_area: body.supervisor_area, fgs_branch: body.fgs_branch, answers: body.answers,
    }));
  } catch (e) { return handleError(e); }
}
