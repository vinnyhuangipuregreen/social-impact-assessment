import { z } from 'zod';
import { ok } from '@/lib/api';
import { deleteTitle, renameTitle } from '@/services/group-titles';
import { titleFail } from '@/lib/group-titles-api';

export const dynamic = 'force-dynamic';

/** 修改職稱名稱 */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { name } = z.object({ name: z.string().max(100) }).parse(await req.json());
    return ok(await renameTitle(params.id, name));
  } catch (e) { return titleFail(e); }
}

/** 刪除職稱 */
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try { return ok({ titles: await deleteTitle(params.id) }); } catch (e) { return titleFail(e); }
}
