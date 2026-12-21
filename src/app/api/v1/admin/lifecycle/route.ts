import { ok, handleError } from '@/lib/api';
import { currentVersion, listLifecycleHistory, saveLifecycle } from '@/services/lifecycle';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [current, history] = await Promise.all([currentVersion(), listLifecycleHistory()]);
    return ok({ current, history });
  } catch (e) { return handleError(e); }
}

export async function PUT(req: Request) {
  try { return ok(await saveLifecycle(await req.json(), 'admin')); } catch (e) { return handleError(e); }
}
