import { ok, fail } from '@/lib/api';
import { regionEventZ } from '@/lib/validation';
import { EVENT_TYPES } from '@/lib/types';
import { createEvent } from '@/services/events';
import { saveRegionEventInfo } from '@/services/group-reg';
import { audit } from '@/services/settings';
import { groupFail, parseImage } from '@/lib/group-api';

export const dynamic = 'force-dynamic';

/** 後台新增督導區活動（總會建立，開放各督導區團報；同樣產生 T0～T3 問卷） */
export async function POST(req: Request) {
  try {
    const b = regionEventZ.parse(await req.json());
    if (!(EVENT_TYPES as readonly string[]).includes(b.type)) return fail(422, 'VALIDATION', '請選擇活動類型', { type: '請選擇活動類型' });
    const image = parseImage(b.size_image);
    const id = await createEvent('', { name: b.name, type: b.type, event_date: b.event_date, expected_count: b.expected_count, budget: b.budget,
      city: b.city, district: b.district, description: b.description, template_id: b.template_id }, 'region');
    await saveRegionEventInfo(id, { group_start: b.group_start, group_end: b.group_end, active: b.group_active, shuttle: b.shuttle, notes: b.notes, sizes: b.sizes }, image);
    await audit('admin', 'region_event.create', id, b.name);
    return ok({ id }, { status: 201 });
  } catch (e) {
    if ((e as Error).message === 'TEMPLATE_UNAVAILABLE') return fail(422, 'TEMPLATE', '此活動類型的問卷模板已停用', { type: '問卷模板已停用' });
    return groupFail(e);
  }
}
