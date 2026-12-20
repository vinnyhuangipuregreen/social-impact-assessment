import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { startLineBinding } from '@/services/survey';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { token } = z.object({ token: z.string().min(10) }).parse(await req.json());
    return ok(await startLineBinding(token));
  } catch (e) { return handleError(e); }
}
