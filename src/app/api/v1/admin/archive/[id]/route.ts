import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { purgeArchive } from '@/services/archive';

export const dynamic = 'force-dynamic';

/** 永久刪除封存資料 */
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const { confirm } = z.object({ confirm: z.string() }).parse(await req.json());
    return ok(await purgeArchive(params.id, confirm));
  } catch (e) { return handleError(e); }
}
