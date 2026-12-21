import { z } from 'zod';
import { ok, fail, handleError } from '@/lib/api';
import { eventAdminZ } from '@/lib/validation';
import { getEvent } from '@/services/events';
import { deleteEvent, updateEvent } from '@/services/event-admin';

export const dynamic = 'force-dynamic';
type Ctx = { params: { id: string } };

export async function GET(_req: Request, { params }: Ctx) {
  const e = await getEvent(params.id);
  return e ? ok(e) : fail(404, 'NOT_FOUND', '找不到活動');
}

export async function PUT(req: Request, { params }: Ctx) {
  try { return ok(await updateEvent(params.id, eventAdminZ.parse(await req.json()))); } catch (e) { return handleError(e); }
}

export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const { confirm, reason } = z.object({ confirm: z.string(), reason: z.string().max(200).default('') }).parse(await req.json());
    return ok(await deleteEvent(params.id, confirm, reason));
  } catch (e) { return handleError(e); }
}
