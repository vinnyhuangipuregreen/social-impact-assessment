import { ok, fail, handleError } from '@/lib/api';
import { getBranchSession } from '@/lib/auth';
import { eventCreateZ } from '@/lib/validation';
import { createEvent, listEvents } from '@/services/events';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await getBranchSession();
  if (!s) return fail(401, 'UNAUTHORIZED', '請先登入');
  return ok(await listEvents({ branchId: s.sub }));
}

export async function POST(req: Request) {
  try {
    const s = await getBranchSession();
    if (!s) return fail(401, 'UNAUTHORIZED', '請先登入');
    const input = eventCreateZ.parse(await req.json());
    const id = await createEvent(s.sub, input);
    await audit(s.code, 'event.create', id, input.name);
    return ok({ id }, { status: 201 });
  } catch (e) {
    if ((e as Error).message === 'TEMPLATE_UNAVAILABLE') return fail(422, 'TEMPLATE', '所選問卷模板已停用，請重新選擇');
    return handleError(e);
  }
}
