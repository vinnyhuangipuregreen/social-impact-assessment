import { NextResponse } from 'next/server';
import { ok, handleError } from '@/lib/api';
import { ImportError } from '@/services/branch-import';
import { importRegionMaster, parseRegionXlsx } from '@/services/region-accounts';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * 督導區帳號批次上傳（格式同 督導區帳號_20261224.xlsx）。form-data：file（.xlsx）、mode＝preview（只預覽，預設）或 apply（寫入）。
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get('file');
    const mode = String(form.get('mode') ?? 'preview');
    if (!(file instanceof File)) return fail('請選擇要上傳的督導區帳號檔（.xlsx）');
    if (!/\.xlsx$/i.test(file.name)) return fail('只接受 Excel（.xlsx）檔案');
    if (file.size > MAX_BYTES) return fail('檔案太大（上限 5 MB）');
    const rows = await parseRegionXlsx(await file.arrayBuffer());
    const result = await importRegionMaster(rows, { dryRun: mode !== 'apply', actor: 'admin', fileName: file.name });
    return ok({ mode: mode === 'apply' ? 'apply' : 'preview', fileName: file.name, ...result });
  } catch (e) {
    if (e instanceof ImportError) return fail(e.message, e.details);
    return handleError(e);
  }
}

function fail(message: string, details: string[] = []) {
  return NextResponse.json({ ok: false, error: { code: 'IMPORT', message, details } }, { status: 422 });
}
