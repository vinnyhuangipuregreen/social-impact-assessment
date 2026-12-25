import { buildGroupTemplate, groupTemplateName } from '@/services/group-excel';
import { groupFail, xlsxResponse } from '@/lib/group-api';

export const dynamic = 'force-dynamic';

/** 團報名單範例檔（?region=督導區 id 時附該督導區的分會下拉選單） */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const region = new URL(req.url).searchParams.get('region') ?? undefined;
    return xlsxResponse(await buildGroupTemplate(params.id, region), await groupTemplateName(region));
  } catch (e) { return groupFail(e); }
}
