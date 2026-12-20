import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { testDriver } from '@/services/notifications';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { driver } = z.object({ driver: z.enum(['mock', 'webhook', 'line']) }).parse(await req.json());
    const r = await testDriver(driver);
    await audit('admin', 'notify.test', driver, r.message);
    return ok(r);
  } catch (e) { return handleError(e); }
}
