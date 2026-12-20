import { ok, fail, handleError } from '@/lib/api';
import { parseOrgCsv } from '@/lib/org';
import { importOrganization } from '@/services/organization';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

/** 匯入組織 CSV：以分會代碼為鍵新增或更新；dryRun=1 只檢查不寫入 */
export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const text = await req.text();
    if (text.length > 2_000_000) return fail(413, 'TOO_LARGE', '檔案過大（上限 2MB）');
    const { rows, errors } = parseOrgCsv(text);
    if (!rows.length) return fail(422, 'EMPTY', errors[0] ?? '沒有可匯入的資料');
    if (url.searchParams.get('dryRun') === '1') return ok({ dryRun: true, rows: rows.length, regions: new Set(rows.map((r) => r.region)).size, errors });
    if (errors.length) return fail(422, 'VALIDATION', `有 ${errors.length} 列格式錯誤，請修正後再匯入`, Object.fromEntries(errors.slice(0, 20).map((e, i) => [String(i), e])));
    const r = await importOrganization(rows);
    await audit('admin', 'org.import', `${rows.length} 列`, `新增督導區 ${r.regionsCreated}、新增分會 ${r.created}、更新分會 ${r.updated}`);
    return ok(r);
  } catch (e) { return handleError(e); }
}
