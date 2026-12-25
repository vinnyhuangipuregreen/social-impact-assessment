import { ok } from '@/lib/api';
import { deleteRegistration } from '@/services/group-reg';
import { groupFail } from '@/lib/group-api';

export const dynamic = 'force-dynamic';

/** 後台刪除一份團報 */
export async function DELETE(_req: Request, { params }: { params: { regId: string } }) {
  try { await deleteRegistration(params.regId, 'admin'); return ok({ done: true }); } catch (e) { return groupFail(e); }
}
