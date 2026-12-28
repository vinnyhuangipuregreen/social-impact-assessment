import { z } from 'zod';
import { ok } from '@/lib/api';
import { setGroupActive, updateGroup } from '@/services/groups';
import { groupBodyZ, groupFail } from '@/lib/groups-api';

export const dynamic = 'force-dynamic';

const patchZ = z.union([
  z.object({ action: z.literal('toggle'), active: z.boolean() }),
  groupBodyZ.extend({ action: z.literal('update') }),
]);

/** 修改團體資料（action=update）或停用／啟用（action=toggle） */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const body = patchZ.parse(await req.json());
    if (body.action === 'toggle') { await setGroupActive(params.id, body.active); return ok({}); }
    const { action: _a, ...input } = body; void _a;
    return ok(await updateGroup(params.id, input));
  } catch (e) { return groupFail(e); }
}
