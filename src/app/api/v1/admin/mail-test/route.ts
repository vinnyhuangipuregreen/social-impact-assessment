import { ok, handleError } from '@/lib/api';
import { sendTestMail } from '@/services/mail-notify';
import { mailConfigured, mailSender } from '@/adapters/mail';

export const dynamic = 'force-dynamic';

/** 寄信設定狀態（不回傳密碼） */
export async function GET() {
  return ok({ configured: mailConfigured(), sender: mailSender() });
}

/** 寄送測試信到測試收件者 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    return ok(await sendTestMail(body?.audience === 'region' ? 'region' : 'branch'));
  } catch (e) { return handleError(e); }
}
