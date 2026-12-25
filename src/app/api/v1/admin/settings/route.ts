import { z } from 'zod';
import { ok, fail, handleError } from '@/lib/api';
import { audit, publicSettings, updateSettings } from '@/services/settings';

export const dynamic = 'force-dynamic';

const ALLOWED = ['notify_driver', 'demo_hints', 'time_lock_mode', 'webhook_url', 'line_channel_access_token', 'line_channel_secret',
  'line_api_endpoint', 'line_webhook_url', 'cors_whitelist', 'org_name',
  // Email 通知：分會登入核發碼、督導區登入核發碼各自一組
  'mail_test_mode', 'mail_test_to', 'mail_from_name', 'region_mail_test_mode', 'region_mail_test_to', 'region_mail_from_name'] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  return ok(await publicSettings());
}

export async function PUT(req: Request) {
  try {
    const body = z.record(z.string().max(2000)).parse(await req.json());
    const patch = Object.fromEntries(Object.entries(body).filter(([k]) => (ALLOWED as readonly string[]).includes(k)));
    if (patch.notify_driver && !['mock', 'webhook', 'line'].includes(patch.notify_driver)) delete patch.notify_driver;
    for (const k of ['mail_test_mode', 'region_mail_test_mode']) if (k in patch && !['true', 'false'].includes(patch[k])) delete patch[k];
    for (const k of ['mail_test_to', 'region_mail_test_to']) {
      if (k in patch) { patch[k] = patch[k].trim(); if (patch[k] && !EMAIL.test(patch[k])) return fail(400, 'INVALID_EMAIL', `測試收件者的信箱格式不正確：${patch[k]}`); }
    }
    for (const k of ['mail_from_name', 'region_mail_from_name']) if (k in patch) patch[k] = patch[k].trim().slice(0, 40);
    await updateSettings(patch);
    await audit('admin', 'settings.update', Object.keys(patch).join(','));
    return ok(await publicSettings());
  } catch (e) { return handleError(e); }
}
