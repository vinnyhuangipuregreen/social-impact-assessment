import { REGION_SAMPLE_B64, REGION_SAMPLE_NAME } from '@/data/region-sample';

export const dynamic = 'force-dynamic';

/** 下載「督導區帳號範例檔案」（管理員登入後才可下載） */
export async function GET() {
  const buf = Buffer.from(REGION_SAMPLE_B64, 'base64');
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="region-sample.xlsx"; filename*=UTF-8''${encodeURIComponent(REGION_SAMPLE_NAME)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
