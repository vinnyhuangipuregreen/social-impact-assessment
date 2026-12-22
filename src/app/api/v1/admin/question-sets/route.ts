import { ok, handleError } from '@/lib/api';
import { listQuestionSets } from '@/services/question-sets';

export const dynamic = 'force-dynamic';

export async function GET() {
  try { return ok(await listQuestionSets()); } catch (e) { return handleError(e); }
}
