import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getBranchSession } from '@/lib/auth';
import { getEventReport } from '@/services/event-admin';
import { PageHeader, PhaseBadge } from '@/components/ui';
import { STAGES } from '@/lib/types';
import { BranchEventActions } from '@/components/BranchEventActions';
import { ReportView } from '@/app/admin/(console)/events/[id]/report/ReportView';

export const dynamic = 'force-dynamic';
export const metadata = { title: '活動報表' };

export default async function BranchEventReport({ params }: { params: { id: string } }) {
  const s = await getBranchSession();
  if (!s) redirect('/branch');
  const report = await getEventReport(params.id);
  if (!report || report.event.branch_id !== s.sub || report.event.scope === 'region') notFound();
  if (report.event.id !== params.id) redirect(`/branch/events/${report.event.id}/report`);
  const e = report.event;
  return (
    <div className="container-page py-10">
      <Link href={`/branch/events/${e.id}`} className="btn-ghost btn-sm mb-4"><ArrowLeft className="h-4 w-4" />回到活動內容</Link>
      <PageHeader eyebrow={`活動報表 · ${e.id}`} title={<span className="flex flex-wrap items-center gap-3">{e.name}<PhaseBadge phase={e.phase} /></span>}
        action={<BranchEventActions id={e.id} name={e.name} responses={STAGES.reduce((a, st) => a + e.counts[st], 0)} report={false} redirect="/branch" />} />
      <ReportView report={report} downloadBase={`/api/v1/branch/events/${e.id}/report`} canReset={false} sroiSaveUrl={`/api/v1/branch/events/${e.id}/sroi`} />
    </div>
  );
}
