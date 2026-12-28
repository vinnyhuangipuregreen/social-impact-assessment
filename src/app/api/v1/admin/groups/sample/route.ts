import { GROUP_SAMPLE_B64, GROUP_SAMPLE_NAME } from '@/data/group-sample';

export const dynamic = 'force-dynamic';

/** 下載「團體範例檔案」（管理員登入後才可下載） */
export async function GET() {
  return new Response(Buffer.from(GROUP_SAMPLE_B64, 'base64'), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="group-sample.xlsx"; filename*=UTF-8''${encodeURIComponent(GROUP_SAMPLE_NAME)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
