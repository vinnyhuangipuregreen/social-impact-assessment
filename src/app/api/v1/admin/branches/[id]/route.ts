import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { contactHistory, handoverContact, resetBranchPin, setBranchActive } from '@/services/branches';
import { audit } from '@/services/settings';
import { normalizePhone } from '@/lib/util';

export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

export async function GET(_req: Request, { params }: Ctx) {
  return ok(await contactHistory(params.id));
}

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const body = z.discriminatedUnion('action', [
      z.object({ action: z.literal('handover'), contact_name: z.string().trim().min(1).max(20), contact_phone: z.string().refine((v) => !!normalizePhone(v), '手機格式不正確') }),
      z.object({ action: z.literal('reset_pin') }),
      z.object({ action: z.literal('toggle'), active: z.boolean() }),
    ]).parse(await req.json());
    if (body.action === 'handover') {
      await handoverContact(params.id, body.contact_name, body.contact_phone);
      await audit('admin', 'branch.handover', params.id, body.contact_name);
      return ok({ done: true });
    }
    if (body.action === 'reset_pin') {
      const pin = await resetBranchPin(params.id);
      await audit('admin', 'branch.reset_pin', params.id);
      return ok({ pin });
    }
    await setBranchActive(params.id, body.active);
    await audit('admin', body.active ? 'branch.enable' : 'branch.disable', params.id);
    return ok({ done: true });
  } catch (e) { return handleError(e); }
}
