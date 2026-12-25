import { ok, fail } from '@/lib/api';
import { regionEventZ } from '@/lib/validation';
import { one } from '@/adapters/db';
import { updateEvent, EventAdminError } from '@/services/event-admin';
import { saveRegionEventInfo } from '@/services/group-reg';
import { groupFail, parseImage } from '@/lib/group-api';

export const dynamic = 'force-dynamic';

/** 修改督導區活動（活動資訊＋團報設定） */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const ev = await one<{ scope: string }>("SELECT COALESCE(scope,'branch') AS scope FROM sia_events WHERE id = ?", [params.id]);
    if (!ev || ev.scope !== 'region') return fail(404, 'NOT_FOUND', '找不到這個督導區活動');
    const b = regionEventZ.parse(await req.json());
    const image = parseImage(b.size_image);
    const r = await updateEvent(params.id, { branch_id: '', name: b.name, type: b.type, event_date: b.event_date, expected_count: b.expected_count, budget: b.budget,
      city: b.city, district: b.district, description: b.description, template_id: b.template_id });
    await saveRegionEventInfo(params.id, { group_start: b.group_start, group_end: b.group_end, active: b.group_active, shuttle: b.shuttle, notes: b.notes, sizes: b.sizes }, image);
    return ok(r);
  } catch (e) {
    if (e instanceof EventAdminError) return fail(e.status, e.code, e.message, e.fields);
    return groupFail(e);
  }
}
