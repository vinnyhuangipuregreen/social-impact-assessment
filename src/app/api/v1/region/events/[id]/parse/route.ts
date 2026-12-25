import { ok, fail, rateLimit, clientIp } from '@/lib/api';
import { getRegionSession } from '@/lib/auth';
import { parseGroupXlsx } from '@/services/group-excel';
import { groupFail } from '@/lib/group-api';

export const dynamic = 'force-dynamic';

/** 讀取上傳的團報名單 Excel，回傳名單帶入畫面（不寫入） */
export async function POST(req: Request) {
  try {
    if (!rateLimit(`group-parse:${clientIp(req)}`, 20)) return fail(429, 'RATE_LIMIT', '操作次數過多，請稍後再試');
    const s = (await getRegionSession())!;
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File) || !/\.xlsx$/i.test(file.name)) return fail(422, 'IMPORT', '請選擇 Excel（.xlsx）檔案');
    if (file.size > 5 * 1024 * 1024) return fail(422, 'IMPORT', '檔案太大（上限 5 MB）');
    return ok(await parseGroupXlsx(await file.arrayBuffer(), s.sub));
  } catch (e) { return groupFail(e); }
}
