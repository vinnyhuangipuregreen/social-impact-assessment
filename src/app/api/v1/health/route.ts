import { ok, handleError } from '@/lib/api';
import { dbMode } from '@/adapters/db';
import { ensureDb, tableCounts } from '@/services/bootstrap';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureDb();
    return ok({ status: 'healthy', db: dbMode(), tables: await tableCounts(), time: new Date().toISOString() });
  } catch (e) { return handleError(e); }
}
