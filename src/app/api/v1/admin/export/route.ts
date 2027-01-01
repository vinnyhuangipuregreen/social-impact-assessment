import { buildReport, toCsv, toXlsx } from '@/services/export';
import { asDashScope } from '@/services/analytics';
import { audit } from '@/services/settings';
import { taipeiDate } from '@/lib/util';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const kindParam = u.searchParams.get('kind') ?? 'all';
  const kind = (['summary', 'events', 'sroi', 'responses', 'all'].includes(kindParam) ? kindParam : 'all') as 'summary' | 'events' | 'sroi' | 'responses' | 'all';
  const format = u.searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';
  const scope = asDashScope(u.searchParams.get('scope') ?? undefined);
  const sheets = await buildReport(kind, undefined, scope);
  await audit('admin', 'export', `${kind}.${format}${scope === 'all' ? '' : `.${scope}`}`);
  const tag = scope === 'region' ? '-督導區團報專區' : scope === 'branch' ? '-分會籌備專區' : '';
  const filename = `永續影響力評估-${kind}${tag}-${taipeiDate()}.${format}`;
  const disp = `attachment; filename="impact-${kind}-${taipeiDate()}.${format}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
  if (format === 'xlsx') {
    const buf = await toXlsx(sheets);
    return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': disp } });
  }
  return new Response(toCsv(sheets), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': disp } });
}
