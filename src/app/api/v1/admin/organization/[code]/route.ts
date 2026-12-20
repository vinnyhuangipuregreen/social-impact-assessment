import { ok, fail, handleError } from '@/lib/api';
import { updateBranchInfo } from '@/services/organization';
import { audit } from '@/services/settings';
import { branchInfoZ } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request, { params }: { params: { code: string } }) {
  try {
    const info = branchInfoZ.parse(await req.json());
    const okUpdated = await updateBranchInfo(params.code.toUpperCase(), info);
    if (!okUpdated) return fail(404, 'NOT_FOUND', '找不到此分會');
    await audit('admin', 'org.branch.update', params.code, `${info.name}｜${info.verify_status}${info.active ? '' : '｜停用'}`);
    return ok({ code: params.code });
  } catch (e) { return handleError(e); }
}
