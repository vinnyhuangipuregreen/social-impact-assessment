import { ok, fail } from '@/lib/api';
import { parseGroupXlsx } from '@/services/group-excel';
import { groupFail } from '@/lib/group-api';

export const dynamic = 'force-dynamic';

/** 讀取上傳的團報名單 Excel，回傳名單帶入畫面（不寫入） */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file'); const region = String(form.get('region') ?? '');
    if (!(file instanceof File) || !/\.xlsx$/i.test(file.name)) return fail(422, 'IMPORT', '請選擇 Excel（.xlsx）檔案');
    if (file.size > 5 * 1024 * 1024) return fail(422, 'IMPORT', '檔案太大（上限 5 MB）');
    return ok(await parseGroupXlsx(await file.arrayBuffer(), region));
  } catch (e) { return groupFail(e); }
}
