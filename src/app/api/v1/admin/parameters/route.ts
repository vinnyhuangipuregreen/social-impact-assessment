import { ok, handleError } from '@/lib/api';
import { sroiParamsZ } from '@/lib/validation';
import { audit, getSroiParams, saveSroiParams } from '@/services/settings';
import type { SroiParams } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  return ok(await getSroiParams());
}

export async function PUT(req: Request) {
  try {
    const p = sroiParamsZ.parse(await req.json()) as SroiParams;
    await saveSroiParams(p);
    await audit('admin', 'parameters.update', 'sroi', JSON.stringify({ dw: p.deadweight, dp: p.displacement, at: p.attribution }));
    return ok(p);
  } catch (e) { return handleError(e); }
}
