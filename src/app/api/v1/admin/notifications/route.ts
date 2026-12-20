import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { dispatchDue, listNotifications, notificationStats } from '@/services/notifications';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const scope = (u.searchParams.get('scope') ?? 'all') as 'due' | 'upcoming' | 'all';
  const status = u.searchParams.get('status') ?? undefined;
  return ok({ stats: await notificationStats(), items: await listNotifications({ scope, status, limit: 200 }) });
}

export async function POST(req: Request) {
  try {
    const { ids, limit } = z.object({ ids: z.array(z.string()).max(500).optional(), limit: z.number().int().min(1).max(500).optional() }).parse(await req.json().catch(() => ({})));
    return ok(await dispatchDue({ ids, limit, actor: 'admin' }));
  } catch (e) { return handleError(e); }
}
