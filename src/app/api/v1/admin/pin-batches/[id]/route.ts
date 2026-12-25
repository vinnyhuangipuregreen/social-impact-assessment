import { NextResponse } from 'next/server';
import { ok, handleError } from '@/lib/api';
import { BatchError, getPinBatch, sendBatchChunk } from '@/services/pin-batch';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const r = await getPinBatch(params.id);
    if (!r) return NextResponse.json({ ok: false, error: { code: 'NOT_FOUND', message: '找不到這個批次' } }, { status: 404 });
    return ok(r);
  } catch (e) { return handleError(e); }
}

/** 寄送下一段（前端反覆呼叫直到 pending = 0） */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try { return ok(await sendBatchChunk(params.id)); }
  catch (e) {
    if (e instanceof BatchError) return NextResponse.json({ ok: false, error: { code: 'BATCH', message: e.message } }, { status: e.status });
    return handleError(e);
  }
}
