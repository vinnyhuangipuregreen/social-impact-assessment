import { BRANCH_SAMPLE_B64, BRANCH_SAMPLE_NAME } from '@/data/branch-sample';

export const dynamic = 'force-dynamic';

/** 下載「分會帳號範例檔案」（管理員登入後才可下載） */
export async function GET() {
  const buf = Buffer.from(BRANCH_SAMPLE_B64, 'base64');
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="branch-sample.xlsx"; filename*=UTF-8''${encodeURIComponent(BRANCH_SAMPLE_NAME)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
