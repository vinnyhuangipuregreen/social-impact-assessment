import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { createRegion, listOrgRegions } from '@/services/organization';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  return ok(await listOrgRegions());
}

export async function POST(req: Request) {
  try {
    const { name } = z.object({ name: z.string().trim().min(2, '督導區名稱至少 2 個字').max(20) }).parse(await req.json());
    const id = await createRegion(name);
    await audit('admin', 'region.create', id, name);
    return ok({ id }, { status: 201 });
  } catch (e) { return handleError(e); }
}
