import { getRegionSession } from '@/lib/auth';
import { buildGroupTemplate, groupTemplateName } from '@/services/group-excel';
import { groupFail, xlsxResponse } from '@/lib/group-api';

export const dynamic = 'force-dynamic';

/** 團報名單範例檔（附本督導區的分會下拉選單） */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const s = (await getRegionSession())!;
    return xlsxResponse(await buildGroupTemplate(params.id, s.sub), await groupTemplateName(s.sub));
  } catch (e) { return groupFail(e); }
}
