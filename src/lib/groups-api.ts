import { z } from 'zod';
import { NextResponse } from 'next/server';
import { handleError } from '@/lib/api';
import { GroupError } from '@/services/groups';

export const groupBodyZ = z.object({
  name: z.string().max(100), zip: z.string().max(20).default(''), city: z.string().max(20), district: z.string().max(20), address: z.string().max(300).default(''),
});

export function groupFail(e: unknown) {
  if (e instanceof GroupError) return NextResponse.json({ ok: false, error: { code: 'GROUP', message: e.message, details: e.details } }, { status: e.status });
  return handleError(e);
}
