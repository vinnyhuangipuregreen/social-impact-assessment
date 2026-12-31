import { z } from 'zod';
import { ok } from '@/lib/api';
import { createTitle, listTitles, reorderTitles } from '@/services/group-titles';
import { titleFail } from '@/lib/group-titles-api';

export const dynamic = 'force-dynamic';

/** 佛光會職稱清單 */
export async function GET() {
  try { return ok({ titles: await listTitles() }); } catch (e) { return titleFail(e); }
}

/** 新增職稱 */
export async function POST(req: Request) {
  try {
    const { name } = z.object({ name: z.string().max(100) }).parse(await req.json());
    return ok({ titles: await createTitle(name) });
  } catch (e) { return titleFail(e); }
}

/** 調整順序 */
export async function PUT(req: Request) {
  try {
    const { ids } = z.object({ ids: z.array(z.string().max(60)).min(1).max(200) }).parse(await req.json());
    return ok({ titles: await reorderTitles(ids) });
  } catch (e) { return titleFail(e); }
}
