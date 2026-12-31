import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getRegionSession } from '@/lib/auth';
import { getEvent } from '@/services/events';
import { getRegionEventInfo, getRegistration, isOpenForGroup, regionBranches, templeOptions } from '@/services/group-reg';
import { one } from '@/adapters/db';
import { PageHeader } from '@/components/ui';
import { GroupRegForm } from '@/components/group/GroupRegForm';
import { getGroupFee } from '@/services/group-fee';
import { titleNames } from '@/services/group-titles';
import { fmtDate } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata = { title: '督導區團報' };

export default async function RegionEventPage({ params }: { params: { id: string } }) {
  const s = await getRegionSession();
  if (!s) redirect('/region');
  const ev = await getEvent(params.id);
  if (!ev || ev.scope !== 'region') notFound();
  const info = await getRegionEventInfo(ev.id);
  const region = await one<{ id: string; code: string; name: string; area: string }>('SELECT id, code, name, area FROM sia_regions WHERE id = ?', [s.sub]);
  if (!region) redirect('/region');
  if (!isOpenForGroup(info)) {
    return (
      <div className="container-page py-10">
        <Link href="/region" className="mb-3 inline-flex items-center gap-1 text-[15px] font-bold text-forest hover:underline"><ArrowLeft className="h-4 w-4" />回督導區團報專區</Link>
        <div className="card p-8 text-center"><h1 className="text-[24px]">此活動目前不在團報期間</h1>
          <p className="mt-2 text-ink-mute">{info.group_start ? `團報期間：${fmtDate(info.group_start)}～${fmtDate(info.group_end)}` : ''}如需協助請聯繫總會。</p></div>
      </div>
    );
  }
  const [branches, reg, temples, fee, titles] = await Promise.all([regionBranches(region.id), getRegistration(ev.id, region.id), templeOptions(region.id), getGroupFee(), titleNames()]);
  return (
    <div className="container-page py-10">
      <Link href="/region" className="mb-3 inline-flex items-center gap-1 text-[15px] font-bold text-forest hover:underline"><ArrowLeft className="h-4 w-4" />回督導區團報專區</Link>
      <PageHeader eyebrow="督導區團報" title={ev.name} desc={`活動日期 ${fmtDate(ev.event_date)}・${ev.location}・團報期間 ${fmtDate(info.group_start)}～${fmtDate(info.group_end)}`} />
      <GroupRegForm mode="region" eventId={ev.id} eventName={ev.name} description={ev.description} region={region} branches={branches} temples={temples} titles={titles} fee={fee} eventDate={ev.event_date} info={info} initial={reg}
        saveUrl={`/api/v1/region/events/${ev.id}/registration`} templateUrl={`/api/v1/region/events/${ev.id}/template`} parseUrl={`/api/v1/region/events/${ev.id}/parse`}
        backHref="/region" doneHref="/region" />
    </div>
  );
}
