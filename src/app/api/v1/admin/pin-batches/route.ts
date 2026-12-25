import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { BatchError, createPinBatch, listPinBatches } from '@/services/pin-batch';

export const dynamic = 'force-dynamic';

const Body = z.object({ branchIds: z.array(z.string().min(1)).min(1), resetEnabled: z.boolean().optional() });

/** 批次發送核發碼：歷程列表 */
export async function GET() {
  try { return ok({ batches: await listPinBatches() }); } catch (e) { return handleError(e); }
}

/** 建立批次（只建立明細，寄送由 /[id] POST 分段處理） */
export async function POST(req: Request) {
  try {
    const body = Body.parse(await req.json());
    return ok(await createPinBatch(body.branchIds, { resetEnabled: !!body.resetEnabled }));
  } catch (e) {
    if (e instanceof BatchError) return NextResponse.json({ ok: false, error: { code: 'BATCH', message: e.message } }, { status: e.status });
    return handleError(e);
  }
}
