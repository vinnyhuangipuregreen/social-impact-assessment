import { z } from 'zod';
import { ok, fail, handleError } from '@/lib/api';
import { getQuestionSet, resetQuestionSet, updateQuestionSet } from '@/services/question-sets';

export const dynamic = 'force-dynamic';
type Ctx = { params: { id: string } };

const questionZ = z.object({
  id: z.string(), type: z.enum(['single', 'multi', 'scale', 'text', 'number']), label: z.string(),
  help: z.string().optional(), required: z.boolean().optional(), options: z.array(z.string()).optional(),
  dimension: z.string().optional(), min: z.number().optional(), max: z.number().optional(), unit: z.string().optional(),
});

export async function GET(_req: Request, { params }: Ctx) {
  const s = await getQuestionSet(params.id);
  return s ? ok(s) : fail(404, 'NOT_FOUND', '找不到這份模板');
}

export async function PUT(req: Request, { params }: Ctx) {
  try {
    const body = z.object({ description: z.string().max(300).default(''), questions: z.array(questionZ).max(80) }).parse(await req.json());
    return ok(await updateQuestionSet(params.id, body));
  } catch (e) { return handleError(e); }
}

/** 還原成系統預設題目 */
export async function POST(_req: Request, { params }: Ctx) {
  try { return ok(await resetQuestionSet(params.id)); } catch (e) { return handleError(e); }
}
