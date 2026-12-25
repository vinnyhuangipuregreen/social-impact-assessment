import { ok, fail, handleError } from '@/lib/api';
import { eventAdminZ } from '@/lib/validation';
import { EVENT_TYPES } from '@/lib/types';
import { createEvent, listEvents } from '@/services/events';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  try { return ok(await listEvents({ scope: 'branch' })); } catch (e) { return handleError(e); }
}

/** 後台新增活動（可替任一分會建立，日期不限今天以後，方便補登） */
export async function POST(req: Request) {
  try {
    const { branch_id, ...input } = eventAdminZ.parse(await req.json());
    if (!(EVENT_TYPES as readonly string[]).includes(input.type)) return fail(422, 'VALIDATION', '請選擇活動類型', { type: '請選擇活動類型' });
    const id = await createEvent(branch_id, input);
    await audit('admin', 'event.create', id, `${input.name}（後台建立）`);
    return ok({ id }, { status: 201 });
  } catch (e) {
    if ((e as Error).message === 'TEMPLATE_UNAVAILABLE') return fail(422, 'TEMPLATE', '所選問卷模板已停用，請重新選擇', { template_id: '模板已停用' });
    return handleError(e);
  }
}
