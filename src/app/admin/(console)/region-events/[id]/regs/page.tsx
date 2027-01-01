import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { PageHeader, PhaseBadge } from '@/components/ui';
import { getEvent } from '@/services/events';
import { getRegionEventInfo, listRegistrations } from '@/services/group-reg';
import { listRegionAccounts } from '@/services/region-accounts';
import { STAGES } from '@/lib/types';
import { fmtDate } from '@/lib/util';
import { EventActions } from '../../../events/[id]/EventActions';
import { RegistrationTable } from '../RegistrationTable';

export const metadata = { title: '團報名單' };
export const dynamic = 'force-dynamic';

/** 督導區活動：團報名單（各督導區團報狀況，可新增、檢視、修改、刪除團報） */
export default async function RegionEventRegs({ params, searchParams }: { params: { id: string }; searchParams: { saved?: string } }) {
  const e = await getEvent(params.id);
  if (!e) notFound();
  if (e.scope !== 'region') redirect(`/admin/events/${e.id}`);
  if (e.id !== params.id) redirect(`/admin/region-events/${e.id}/regs`);
  const [info, regs, regions] = await Promise.all([getRegionEventInfo(e.id), listRegistrations(e.id), listRegionAccounts()]);
  return (
    <>
      <Link href="/admin/region-events" className="mb-3 inline-flex items-center gap-1 text-[15px] font-bold text-forest hover:underline"><ArrowLeft className="h-4 w-4" />回督導區活動管理</Link>
      <PageHeader eyebrow={`團報名單 · ${e.id}`} title={<span className="flex flex-wrap items-center gap-3">{e.name}<PhaseBadge phase={e.phase} /></span>}
        desc={`活動日期 ${fmtDate(e.event_date)}・團報期間 ${info.group_start ? `${fmtDate(info.group_start)}～${fmtDate(info.group_end)}` : '未設定'}`}
        action={<EventActions id={e.id} name={e.name} responses={STAGES.reduce((a, s) => a + e.counts[s], 0)}
          editHref={`/admin/region-events/${e.id}/edit`} reportHref={`/admin/region-events/${e.id}/report`} redirect="/admin/region-events" region />} />
      {searchParams.saved && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl bg-sprout-50 px-5 py-3 font-bold text-forest">
          <CheckCircle2 className="h-5 w-5" />團報已儲存（{searchParams.saved} 位）。
        </div>
      )}
      <RegistrationTable eventId={e.id} regs={regs} regions={regions.filter((r) => r.active).map((r) => ({ id: r.id, code: r.code, name: r.name, area: r.area }))} />
    </>
  );
}
