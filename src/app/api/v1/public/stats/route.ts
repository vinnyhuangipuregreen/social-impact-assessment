import { ok, handleError } from '@/lib/api';
import { getDashboard } from '@/services/analytics';

export const dynamic = 'force-dynamic';

/** 公開統計：僅彙總數據，不含任何個資 */
export async function GET() {
  try {
    const d = await getDashboard();
    return ok({ kpi: d.kpi, funnel: d.funnel, byType: d.byType, byRegion: d.byRegion, org: d.org, dimTrend: d.dimTrend, monthly: d.monthly });
  } catch (e) { return handleError(e); }
}
