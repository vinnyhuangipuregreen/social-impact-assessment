import { all } from '@/adapters/db';
import { PageHeader } from '@/components/ui';
import { isOpenForGroup, listRegionEvents } from '@/services/group-reg';
import { listRegionAccounts } from '@/services/region-accounts';
import { archiveCount } from '@/services/archive';
import { taipeiDate } from '@/lib/util';
import { RegionEventsBrowser, type RegionEventItem } from './RegionEventsBrowser';

export const metadata = { title: '督導區活動管理' };
export const dynamic = 'force-dynamic';

export default async function RegionEventsPage({ searchParams }: { searchParams: { region?: string; phase?: string; city?: string; district?: string } }) {
  const [events, regions, archived, regRows] = await Promise.all([
    listRegionEvents(), listRegionAccounts(), archiveCount('region'),
    all<{ event_id: string; name: string }>('SELECT g.event_id, r.name FROM sia_group_regs g JOIN sia_regions r ON r.id = g.region_id ORDER BY r.code'),
  ]);
  const today = taipeiDate();
  const regBy = new Map<string, string[]>();
  for (const r of regRows) regBy.set(r.event_id, [...(regBy.get(r.event_id) ?? []), r.name]);
  const items: RegionEventItem[] = events.map((e) => {
    const open = isOpenForGroup(e.info, today);
    const status: [string, string] = !e.info.active ? ['已停用', 'bg-red-50 text-red-700'] : open ? ['團報中', 'bg-sprout-50 text-sprout-700']
      : e.info.group_start > today ? ['尚未開始團報', 'bg-gold-50 text-gold-700'] : ['團報已結束', 'bg-gray-100 text-ink-mute'];
    return { ...e, status, regNames: regBy.get(e.id) ?? [] };
  });
  return (
    <>
      <PageHeader title="督導區活動管理" />
      <RegionEventsBrowser events={items} archived={archived} regions={regions.filter((r) => r.active).map((r) => r.name)}
        initial={{ region: searchParams.region ?? '', phase: searchParams.phase ?? '', city: searchParams.city ?? '', district: searchParams.district ?? '' }} />
    </>
  );
}
