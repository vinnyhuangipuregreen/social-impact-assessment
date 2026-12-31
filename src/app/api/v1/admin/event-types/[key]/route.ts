import { z } from 'zod';
import { ok } from '@/lib/api';
import { deleteEventType, renameEventType } from '@/services/event-types';
import { typeFail } from '@/lib/event-types-api';

export const dynamic = 'force-dynamic';

/** 修改活動類型名稱 */
export async function PATCH(req: Request, { params }: { params: { key: string } }) {
  try {
    const { label } = z.object({ label: z.string().max(200) }).parse(await req.json());
    const r = await renameEventType(params.key, label);
    return ok({ types: r.types, updated: r.updated });
  } catch (e) { return typeFail(e); }
}

/** 刪除活動類型 */
export async function DELETE(_req: Request, { params }: { params: { key: string } }) {
  try { return ok({ types: await deleteEventType(params.key) }); } catch (e) { return typeFail(e); }
}
