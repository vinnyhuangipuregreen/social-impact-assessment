import { notFound, redirect } from 'next/navigation';
import { getBranchSession, requestOrigin } from '@/lib/auth';
import { getEvent } from '@/services/events';
import { PrintButton } from '@/components/ClientBits';
import { fmtDate } from '@/lib/util';

export const dynamic = 'force-dynamic';

export default async function PosterPage({ params }: { params: { id: string } }) {
  const s = await getBranchSession();
  const e = await getEvent(params.id);
  if (e && e.id !== params.id) redirect(`/branch/events/${e.id}/poster`);
  if (!e || !s || e.branch_id !== s.sub) notFound();
  const path = `/survey/${e.id}/T1`;
  return (
    <div className="container-page py-8">
      <div className="no-print mb-6 flex justify-center"><PrintButton /></div>
      <div className="mx-auto max-w-[640px] overflow-hidden rounded-3xl border-4 border-forest bg-white text-center">
        <div className="bg-forest px-8 py-6 text-white">
          <div className="text-[16px] font-bold tracking-[0.3em] text-gold">SIA 社會影響力評估</div>
          <div className="mt-2 text-[30px] font-black">{e.name}</div>
          <div className="mt-1 text-white/80">{fmtDate(e.event_date)} · {e.branch_name}</div>
        </div>
        <div className="px-8 py-8">
          <div className="text-[26px] font-black text-forest">掃描填寫活動回饋問卷</div>
          <p className="mt-2 text-[18px] text-ink-soft">約 3 分鐘，您的回饋讓善的影響被看見</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/v1/qr?path=${encodeURIComponent(path)}`} alt="T1 問卷 QR Code" className="mx-auto my-6 h-72 w-72" />
          <div className="break-all font-mono text-[14px] text-ink-mute">{requestOrigin()}{path}</div>
        </div>
        <div className="bg-sprout-50 px-8 py-4 text-[16px] font-bold text-sprout-700">請使用報名時的手機號碼填寫，以便串聯追蹤</div>
      </div>
    </div>
  );
}
