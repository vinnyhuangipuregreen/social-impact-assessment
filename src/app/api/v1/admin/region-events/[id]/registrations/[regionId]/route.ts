import { ok } from '@/lib/api';
import { groupRegZ } from '@/lib/validation';
import { getRegistration, saveRegistration } from '@/services/group-reg';
import { groupFail } from '@/lib/group-api';

export const dynamic = 'force-dynamic';
type Ctx = { params: { id: string; regionId: string } };

/** 後台檢視某督導區的團報 */
export async function GET(_req: Request, { params }: Ctx) {
  try { return ok(await getRegistration(params.id, params.regionId)); } catch (e) { return groupFail(e); }
}

/** 後台新增／修改團報（不受團報期間限制） */
export async function PUT(req: Request, { params }: Ctx) {
  try {
    const body = groupRegZ.parse(await req.json());
    return ok(await saveRegistration(params.id, params.regionId, body, { by: 'admin', label: 'admin' }));
  } catch (e) { return groupFail(e); }
}
