import { ok, handleError } from '@/lib/api';
import { restoreArchive } from '@/services/archive';

export const dynamic = 'force-dynamic';

/** 由封存區復原活動 */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try { return ok(await restoreArchive(params.id)); } catch (e) { return handleError(e); }
}
