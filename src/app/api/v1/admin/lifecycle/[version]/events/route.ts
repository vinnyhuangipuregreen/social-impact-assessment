import { ok, fail, handleError } from '@/lib/api';
import { listAppliedEvents } from '@/services/lifecycle';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { version: string } }) {
  try {
    const v = Number(params.version);
    if (!Number.isInteger(v) || v < 0) return fail(400, 'BAD_VERSION', '版本號錯誤');
    return ok(await listAppliedEvents(v));
  } catch (e) { return handleError(e); }
}
