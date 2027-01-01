import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PageHeader, PhaseBadge } from '@/components/ui';
import { getEventReport } from '@/services/event-admin';
import { STAGES } from '@/lib/types';
import { EventActions } from '../../../events/[id]/EventActions';
import { ReportView } from '../../../events/[id]/report/ReportView';

export const metadata = { title: '督導區活動報表' };
export const dynamic = 'force-dynamic';

export default async function RegionEventReportPage({ params }: { params: { id: string } }) {
  const report = await getEventReport(params.id);
  if (!report) notFound();
  if (report.event.scope !== 'region') redirect(`/admin/events/${report.event.id}/report`);
  if (report.event.id !== params.id) redirect(`/admin/region-events/${report.event.id}/report`);
  const e = report.event;
  return (
    <>
      <Link href={`/admin/region-events/${e.id}`} className="mb-3 inline-flex items-center gap-1 text-[15px] font-bold text-forest hover:underline"><ArrowLeft className="h-4 w-4" />回活動內容</Link>
      <PageHeader eyebrow={`活動報表 · ${e.id}`} title={<span className="flex flex-wrap items-center gap-3">{e.name}<PhaseBadge phase={e.phase} /></span>}
        action={<EventActions id={e.id} name={e.name} responses={STAGES.reduce((a, s) => a + e.counts[s], 0)} report={false}
          editHref={`/admin/region-events/${e.id}/edit`} regsHref={`/admin/region-events/${e.id}/regs`} redirect="/admin/region-events" region />} />
      <ReportView report={report} />
    </>
  );
}
