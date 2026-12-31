import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getEvent } from '@/services/events';
import { getRegionEventInfo, getRegistration, regionBranches, templeOptions } from '@/services/group-reg';
import { one } from '@/adapters/db';
import { PageHeader } from '@/components/ui';
import { GroupRegForm } from '@/components/group/GroupRegForm';
import { getGroupFee } from '@/services/group-fee';
import { titleNames } from '@/services/group-titles';
import { fmtDate } from '@/lib/util';

export const metadata = { title: '督導區團報' };
export const dynamic = 'force-dynamic';

export default async function AdminGroupReg({ params, searchParams }: { params: { id: string; regionId: string }; searchParams: { view?: string } }) {
  const ev = await getEvent(params.id);
  if (!ev || ev.scope !== 'region') notFound();
  const region = await one<{ id: string; code: string; name: string; area: string }>('SELECT id, code, name, area FROM sia_regions WHERE id = ?', [params.regionId]);
  if (!region) notFound();
  const [info, branches, reg, temples, fee, titles] = await Promise.all([getRegionEventInfo(ev.id), regionBranches(region.id), getRegistration(ev.id, region.id), templeOptions(region.id), getGroupFee(), titleNames()]);
  const view = !!searchParams.view && !!reg;
  const back = `/admin/region-events/${ev.id}`;
  return (
    <>
      <Link href={back} className="mb-3 inline-flex items-center gap-1 text-[15px] font-bold text-forest hover:underline"><ArrowLeft className="h-4 w-4" />回團報狀況</Link>
      <PageHeader eyebrow={`${ev.name}・${fmtDate(ev.event_date)}`} title={`${region.code} ${region.name}｜${view ? '檢視團報' : reg ? '修改團報' : '新增團報'}`} />
      <GroupRegForm mode="admin" readOnly={view} eventId={ev.id} eventName={ev.name} description={ev.description} region={region} branches={branches} temples={temples} titles={titles} fee={fee} eventDate={ev.event_date} info={info} initial={reg}
        saveUrl={`/api/v1/admin/region-events/${ev.id}/registrations/${region.id}`} templateUrl={`/api/v1/admin/region-events/${ev.id}/template?region=${region.id}`}
        parseUrl={`/api/v1/admin/region-events/${ev.id}/parse`} backHref={back} doneHref={back} />
      {view && <div className="mt-4"><Link href={`/admin/region-events/${ev.id}/reg/${region.id}`} className="btn-primary btn-sm">修改這份團報</Link></div>}
    </>
  );
}
