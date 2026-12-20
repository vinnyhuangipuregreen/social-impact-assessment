import { z } from 'zod';
import { ok, fail, handleError } from '@/lib/api';
import { deleteRegionIfEmpty, renameRegion } from '@/services/organization';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { name } = z.object({ name: z.string().trim().min(2).max(20) }).parse(await req.json());
    await renameRegion(params.id, name);
    await audit('admin', 'region.rename', params.id, name);
    return ok({ done: true });
  } catch (e) { return handleError(e); }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const r = await deleteRegionIfEmpty(params.id);
  if (r === 'not_empty') return fail(409, 'NOT_EMPTY', '此督導區仍有分會，請先將分會移到其他督導區');
  await audit('admin', 'region.delete', params.id);
  return ok({ done: true });
}
