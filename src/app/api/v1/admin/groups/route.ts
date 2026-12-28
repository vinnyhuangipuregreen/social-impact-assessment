import { ok, handleError } from '@/lib/api';
import { createGroup, listGroups } from '@/services/groups';
import { groupBodyZ, groupFail } from '@/lib/groups-api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try { return ok(await listGroups()); } catch (e) { return handleError(e); }
}

/** 新增團體 */
export async function POST(req: Request) {
  try {
    const id = await createGroup(groupBodyZ.parse(await req.json()));
    return ok({ id });
  } catch (e) { return groupFail(e); }
}
