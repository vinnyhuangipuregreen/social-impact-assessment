import { one } from '@/adapters/db';
import { getBranchSession } from '@/lib/auth';
import { canonicalEventId } from '@/services/events';

/** 前台分會籌備專區：只能操作自己分會的分會活動 */
export async function ownBranchEvent(rawId: string): Promise<{ id: string; session: { sub: string; code: string } } | null> {
  const s = await getBranchSession();
  if (!s) return null;
  const id = (await canonicalEventId(rawId)) ?? rawId;
  const ev = await one<{ branch_id: string; scope: string }>("SELECT branch_id, COALESCE(scope,'branch') AS scope FROM sia_events WHERE id = ?", [id]);
  if (!ev || ev.branch_id !== s.sub || ev.scope !== 'branch') return null;
  return { id, session: { sub: s.sub, code: s.code } };
}
