import { z } from 'zod';
import { ok, fail, handleError } from '@/lib/api';
import { eventCreateZ } from '@/lib/validation';
import { isEventType } from '@/services/event-type-store';
import { deleteEvent, updateEvent } from '@/services/event-admin';
import { ownBranchEvent } from '@/lib/branch-event';
import { one } from '@/adapters/db';

export const dynamic = 'force-dynamic';
type Ctx = { params: { id: string } };

/** 分會籌備專區：修改自己分會的活動（規則同後台：已有填答時不可更換活動類型） */
export async function PUT(req: Request, { params }: Ctx) {
  try {
    const own = await ownBranchEvent(params.id);
    if (!own) return fail(404, 'NOT_FOUND', '找不到這個活動，或不是本分會的活動');
    const input = eventCreateZ.parse(await req.json());
    // 沿用原本的活動類型（含已停用的舊類型）不需檢查；改成其他類型時須是「參數設定」中的類型
    const cur = await one<{ type: string }>('SELECT type FROM sia_events WHERE id = ?', [own.id]);
    if (input.type !== cur?.type && !(await isEventType(input.type))) return fail(422, 'VALIDATION', '請選擇活動類型', { type: '請選擇活動類型' });
    return ok(await updateEvent(own.id, { ...input, branch_id: own.session.sub, template_id: '' }, own.session.code));
  } catch (e) { return handleError(e); }
}

/** 分會籌備專區：刪除自己分會的活動（刪除前完整封存，總會可復原） */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const own = await ownBranchEvent(params.id);
    if (!own) return fail(404, 'NOT_FOUND', '找不到這個活動，或不是本分會的活動');
    const { confirm, reason } = z.object({ confirm: z.string(), reason: z.string().max(200).default('') }).parse(await req.json());
    return ok(await deleteEvent(own.id, confirm, reason, own.session.code));
  } catch (e) { return handleError(e); }
}
