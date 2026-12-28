import { ok } from '@/lib/api';
import { importGroups, parseGroupXlsx } from '@/services/groups';
import { groupFail } from '@/lib/groups-api';
import { GroupError } from '@/services/groups';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BYTES = 5 * 1024 * 1024;

/** 團體批次匯入（格式同 團體_20261228.xlsx）。form-data：file（.xlsx）、mode＝preview（只預覽，預設）或 apply（寫入） */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    const mode = String(form.get('mode') ?? 'preview');
    if (!(file instanceof File)) throw new GroupError('請選擇要上傳的團體檔（.xlsx）');
    if (!/\.xlsx$/i.test(file.name)) throw new GroupError('只接受 Excel（.xlsx）檔案');
    if (file.size > MAX_BYTES) throw new GroupError('檔案太大（上限 5 MB）');
    const rows = await parseGroupXlsx(await file.arrayBuffer());
    const result = await importGroups(rows, { dryRun: mode !== 'apply', actor: 'admin', fileName: file.name });
    return ok({ mode: mode === 'apply' ? 'apply' : 'preview', fileName: file.name, ...result });
  } catch (e) { return groupFail(e); }
}
