import { ok, fail, handleError } from '@/lib/api';
import { eventSroiInputZ } from '@/lib/sroi-api';
import { ownBranchEvent } from '@/lib/branch-event';
import { saveEventSroiInput } from '@/services/sroi';

export const dynamic = 'force-dynamic';

/** 前台分會：只能填報自己分會活動的實際參加人數、補登時數與人工成果（不可改單價與折減率） */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const own = await ownBranchEvent(params.id);
    if (!own) return fail(403, 'FORBIDDEN', '只能填報自己分會的活動');
    const b = eventSroiInputZ.parse(await req.json());
    return ok(await saveEventSroiInput(own.id, { actual_count: b.actual_count, extra_cadre_hours: b.extra_cadre_hours, manual: b.manual, disabled: b.disabled }, `branch:${own.session.code}`));
  } catch (e) { return handleError(e); }
}
