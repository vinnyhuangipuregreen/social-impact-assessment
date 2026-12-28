import { z } from 'zod';
import { NextResponse } from 'next/server';
import { ok, handleError } from '@/lib/api';
import { FeeError, getGroupFee, groupFeeHistory, saveGroupFee } from '@/services/group-fee';

export const dynamic = 'force-dynamic';

/** 植樹功德金設定與變更紀錄 */
export async function GET() {
  try {
    const [fee, history] = await Promise.all([getGroupFee(), groupFeeHistory()]);
    return ok({ fee, history });
  } catch (e) { return handleError(e); }
}

const bodyZ = z.object({ format: z.string().max(100), unit: z.coerce.number() });

export async function PUT(req: Request) {
  try {
    const r = await saveGroupFee(bodyZ.parse(await req.json()));
    return ok({ ...r, history: await groupFeeHistory() });
  } catch (e) {
    if (e instanceof FeeError) return NextResponse.json({ ok: false, error: { code: 'VALIDATION', message: e.message, fields: e.fields } }, { status: 422 });
    return handleError(e);
  }
}
