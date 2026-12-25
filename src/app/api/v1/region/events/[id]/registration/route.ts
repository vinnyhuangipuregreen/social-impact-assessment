import { ok } from '@/lib/api';
import { groupRegZ } from '@/lib/validation';
import { getRegionSession } from '@/lib/auth';
import { getRegistration, saveRegistration } from '@/services/group-reg';
import { groupFail } from '@/lib/group-api';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const s = (await getRegionSession())!;
    return ok(await getRegistration(params.id, s.sub));
  } catch (e) { return groupFail(e); }
}

/** 督導區送出／修改團報（團報期間內） */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const s = (await getRegionSession())!;
    const body = groupRegZ.parse(await req.json());
    return ok(await saveRegistration(params.id, s.sub, body, { by: 'region', label: s.code }));
  } catch (e) { return groupFail(e); }
}
