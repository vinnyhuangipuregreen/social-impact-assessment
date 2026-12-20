import { ok, handleError } from '@/lib/api';
import { getLifecycle, saveLifecycle } from '@/services/lifecycle';

export const dynamic = 'force-dynamic';

export async function GET() {
  try { return ok(await getLifecycle()); } catch (e) { return handleError(e); }
}

export async function PUT(req: Request) {
  try { return ok(await saveLifecycle(await req.json())); } catch (e) { return handleError(e); }
}
