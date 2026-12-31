import { exportOrganizationCsv } from '@/services/organization';
import { audit } from '@/services/settings';
import { taipeiDate } from '@/lib/util';

export const dynamic = 'force-dynamic';

export async function GET() {
  const csv = await exportOrganizationCsv();
  await audit('admin', 'org.export', 'organization.csv');
  const filename = `永續影響力評估-組織架構-${taipeiDate()}.csv`;
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="impact-organization-${taipeiDate()}.csv"; filename*=UTF-8''${encodeURIComponent(filename)}` } });
}
