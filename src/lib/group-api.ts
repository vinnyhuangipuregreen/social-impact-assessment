import { NextResponse } from 'next/server';
import { GroupError } from '@/services/group-reg';
import { GroupImportError } from '@/services/group-excel';
import { handleError } from '@/lib/api';

/** 團報相關 API 的錯誤回應（欄位錯誤、名單逐列錯誤一併回傳） */
export function groupFail(e: unknown) {
  if (e instanceof GroupError) return NextResponse.json({ ok: false, error: { code: 'GROUP', message: e.message, fields: e.fields, details: e.rows } }, { status: e.status });
  if (e instanceof GroupImportError) return NextResponse.json({ ok: false, error: { code: 'IMPORT', message: e.message, details: e.details } }, { status: 422 });
  return handleError(e);
}

/** 活動服尺寸參考圖：data URL → base64；只收 JPG／PNG／WebP，2 MB 以內 */
export function parseImage(dataUrl: string | undefined): { data: string; type: string } | 'remove' | undefined {
  if (!dataUrl) return undefined;
  if (dataUrl === 'remove') return 'remove';
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new GroupError('參考圖片只接受 JPG、PNG 或 WebP', 422, { size_image: '只接受 JPG、PNG 或 WebP' });
  if (m[2].length * 0.75 > 2 * 1024 * 1024) throw new GroupError('參考圖片需在 2 MB 以內', 422, { size_image: '圖片需在 2 MB 以內' });
  return { data: m[2], type: m[1] };
}

export function xlsxResponse(buf: Buffer, name: string) {
  return new Response(buf, { headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="group-list.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`,
    'Cache-Control': 'private, no-store',
  } });
}
