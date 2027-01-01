import { ok, fail, handleError } from '@/lib/api';
import { eventSroiInputZ } from '@/lib/sroi-api';
import { canonicalEventId } from '@/services/events';
import { saveEventSroiInput } from '@/services/sroi';
import { one } from '@/adapters/db';

export const dynamic = 'force-dynamic';

/** 後台：填報實際參加人數、補登幹部時數與人工成果 */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = (await canonicalEventId(params.id)) ?? params.id;
    if (!(await one('SELECT id FROM sia_events WHERE id = ?', [id]))) return fail(404, 'NOT_FOUND', '找不到活動');
    const b = eventSroiInputZ.parse(await req.json());
    return ok(await saveEventSroiInput(id, { actual_count: b.actual_count, extra_cadre_hours: b.extra_cadre_hours, manual: b.manual, disabled: b.disabled }, 'admin'));
  } catch (e) { return handleError(e); }
}
