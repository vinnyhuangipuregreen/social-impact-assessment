import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { resetRegionPin, setRegionActive } from '@/services/region-accounts';
import { audit } from '@/services/settings';
import { sendRegionPinMail } from '@/services/mail-notify';
import { one } from '@/adapters/db';

export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

/** 督導區帳號：核發／重設核發碼、啟用／停用 */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const body = z.discriminatedUnion('action', [
      z.object({ action: z.literal('reset_pin') }),
      z.object({ action: z.literal('toggle'), active: z.boolean() }),
    ]).parse(await req.json());
    if (body.action === 'reset_pin') {
      const had = await one<{ pin_hash: string }>('SELECT pin_hash FROM sia_regions WHERE id = ?', [params.id]);
      if (!had) return ok({ pin: '', mail: { sent: false, to: '', test: true, error: '找不到督導區' } });
      const pin = await resetRegionPin(params.id);
      await audit('admin', 'region.reset_pin', params.id);
      const mail = await sendRegionPinMail(params.id, pin, had.pin_hash ? '重設' : '核發');
      return ok({ pin, mail });
    }
    await setRegionActive(params.id, body.active);
    await audit('admin', body.active ? 'region.enable' : 'region.disable', params.id);
    return ok({ done: true });
  } catch (e) { return handleError(e); }
}
