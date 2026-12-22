import { ok, handleError } from '@/lib/api';
import { listArchives } from '@/services/archive';

export const dynamic = 'force-dynamic';

export async function GET() {
  try { return ok(await listArchives()); } catch (e) { return handleError(e); }
}
