import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { audit, publicSettings, updateSettings } from '@/services/settings';

export const dynamic = 'force-dynamic';

const ALLOWED = ['notify_driver', 'demo_hints', 'time_lock_mode', 'webhook_url', 'line_channel_access_token', 'line_channel_secret',
  'line_api_endpoint', 'line_webhook_url', 'cors_whitelist', 'org_name'] as const;

export async function GET() {
  return ok(await publicSettings());
}

export async function PUT(req: Request) {
  try {
    const body = z.record(z.string().max(2000)).parse(await req.json());
    const patch = Object.fromEntries(Object.entries(body).filter(([k]) => (ALLOWED as readonly string[]).includes(k)));
    if (patch.notify_driver && !['mock', 'webhook', 'line'].includes(patch.notify_driver)) delete patch.notify_driver;
    await updateSettings(patch);
    await audit('admin', 'settings.update', Object.keys(patch).join(','));
    return ok(await publicSettings());
  } catch (e) { return handleError(e); }
}
