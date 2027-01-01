import { listEvents } from '@/services/events';
import { archiveCount } from '@/services/archive';
import { listOrgRegions } from '@/services/organization';
import { PageHeader } from '@/components/ui';
import { EventsBrowser } from './EventsBrowser';

export const metadata = { title: '分會活動管理' };
export const dynamic = 'force-dynamic';

export default async function AdminEvents({ searchParams }: { searchParams: { region?: string; code?: string; name?: string; city?: string; district?: string; phase?: string } }) {
  const [events, regions, archived] = await Promise.all([listEvents({ scope: 'branch' }), listOrgRegions(), archiveCount('branch')]);
  return (
    <>
      <PageHeader title="分會活動管理" />
      <EventsBrowser archived={archived} events={events} regions={regions.filter((r) => r.active > 0).map((r) => r.name)}
        initial={{ region: searchParams.region ?? '', code: searchParams.code ?? '', name: searchParams.name ?? '', city: searchParams.city ?? '', district: searchParams.district ?? '', phase: searchParams.phase ?? '' }} />
    </>
  );
}
