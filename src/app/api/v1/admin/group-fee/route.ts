import { z } from 'zod';
import { NextResponse } from 'next/server';
import { ok, handleError } from '@/lib/api';
import { FeeError, groupFeeHistory, listTypeFees, saveGroupFee } from '@/services/group-fee';

export const dynamic = 'force-dynamic';

/** 某活動類型的功德金設定與變更紀錄：?type=活動類型代碼 */
export async function GET(req: Request) {
  try {
    const key = new URL(req.url).searchParams.get('type') ?? '';
    const t = (await listTypeFees()).find((x) => x.key === key);
    if (!t) return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: '找不到這個活動類型' } }, { status: 404 });
    return ok({ fee: t.fee, history: await groupFeeHistory(key) });
  } catch (e) { return handleError(e); }
}

const bodyZ = z.object({ type: z.string().max(60), format: z.string().max(100), unit: z.coerce.number() });

export async function PUT(req: Request) {
  try {
    const b = bodyZ.parse(await req.json());
    const r = await saveGroupFee(b.type, { format: b.format, unit: b.unit });
    return ok({ ...r, history: await groupFeeHistory(b.type) });
  } catch (e) {
    if (e instanceof FeeError) return NextResponse.json({ ok: false, error: { code: e.status === 404 ? 'NOT_FOUND' : 'VALIDATION', message: e.message, fields: e.fields } }, { status: e.status });
    return handleError(e);
  }
}
