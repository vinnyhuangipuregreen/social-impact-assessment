import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { SurveyError } from '@/services/survey';
import { LifecycleError } from '@/services/lifecycle';
import { EventAdminError } from '@/services/event-admin';
import { QuestionSetError } from '@/services/question-sets';
import { SroiConfigError } from '@/services/sroi';

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(status: number, code: string, message: string, fields?: Record<string, string>) {
  return NextResponse.json({ ok: false, error: { code, message, fields } }, { status });
}

export function handleError(e: unknown) {
  if (e instanceof SurveyError) return fail(e.status, e.code, e.message, e.fields);
  if (e instanceof QuestionSetError) return fail(422, 'VALIDATION', e.message, e.fields);
  if (e instanceof SroiConfigError) return fail(422, 'VALIDATION', e.message, e.fields);
  if (e instanceof EventAdminError) return fail(e.status, e.code, e.message, e.fields);
  if (e instanceof LifecycleError) return fail(422, 'VALIDATION', e.message, e.fields);
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const i of e.issues) fields[i.path.join('.') || '_'] = i.message;
    return fail(422, 'VALIDATION', e.issues[0]?.message ?? '資料格式錯誤', fields);
  }
  const msg = (e as Error)?.message ?? 'Unknown';
  if (msg.includes('UNIQUE')) return fail(409, 'CONFLICT', '資料重複（代碼已存在）');
  console.error('[api]', e);
  return fail(500, 'SERVER_ERROR', '系統忙碌中，請稍後再試');
}

/** 簡易記憶體限流（單一實例有效；正式環境建議搭配 Cloudflare Rate Limiting） */
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return true; }
  b.n++;
  return b.n <= max;
}

export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') || 'local';
}
