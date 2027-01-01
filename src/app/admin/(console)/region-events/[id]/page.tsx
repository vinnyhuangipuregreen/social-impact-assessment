import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ExternalLink } from 'lucide-react';
import { Card, LockBadge, PageHeader, PhaseBadge, Progress } from '@/components/ui';
import { getEvent } from '@/services/events';
import { getRegionEventInfo, listRegistrations } from '@/services/group-reg';
import { listRegionAccounts } from '@/services/region-accounts';
import { STAGES, STAGE_META } from '@/lib/types';
import { fmtDate, fmtMoney, fmtNum } from '@/lib/util';
import { EventActions } from '../../events/[id]/EventActions';
import { RegistrationTable } from './RegistrationTable';

export const metadata = { title: '督導區活動' };
export const dynamic = 'force-dynamic';

export default async function RegionEventDetail({ params, searchParams }: { params: { id: string }; searchParams: { created?: string; saved?: string } }) {
  const e = await getEvent(params.id);
  if (!e) notFound();
  if (e.scope !== 'region') redirect(`/admin/events/${e.id}`);
  const [info, regs, regions] = await Promise.all([getRegionEventInfo(e.id), listRegistrations(e.id), listRegionAccounts()]);
  const responses = STAGES.reduce((a, s) => a + e.counts[s], 0);
  const facts: [string, string][] = [
    ['活動代碼', e.id], ['活動類型', e.type], ['活動日期', fmtDate(e.event_date)], ['活動地點', [e.city, e.district].filter(Boolean).join(' ') || '未填'],
    ['預估參加人數', `${fmtNum(e.expected_count)} 人`], ['投入資源', fmtMoney(e.budget)],
    ['團報期間', info.group_start ? `${fmtDate(info.group_start)}～${fmtDate(info.group_end)}` : '未設定'], ['活動狀態', info.active ? '啟用' : '停用（前台不顯示）'],
    ['接駁地點', info.shuttle || '—'],
    ['功德金', !info.need_fee ? '不需要功德金' : info.fee ? `NT$ ${fmtNum(info.fee.unit)}／人（帳號格式 ${info.fee.format}）` : '尚未設定（請至「參數設定」→「功德金」設定）'],
    ['活動服尺寸', !info.need_shirt ? '不需要活動服' : info.sizes_configured ? info.sizes.join('、') : '尚未設定（請至「參數設定」→「活動服尺寸」設定）'],
  ];
  return (
    <>
      <Link href="/admin/region-events" className="mb-3 inline-flex items-center gap-1 text-[15px] font-bold text-forest hover:underline"><ArrowLeft className="h-4 w-4" />回督導區活動管理</Link>
      <PageHeader eyebrow={e.id} title={<span className="flex flex-wrap items-center gap-3">{e.name}<PhaseBadge phase={e.phase} /></span>}
        action={<EventActions id={e.id} name={e.name} responses={responses} editHref={`/admin/region-events/${e.id}/edit`} reportHref={`/admin/region-events/${e.id}/report`} redirect="/admin/region-events" region />} />
      {(searchParams.created || searchParams.saved) && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl bg-sprout-50 px-5 py-3 font-bold text-forest">
          <CheckCircle2 className="h-5 w-5" />{searchParams.created ? '活動已建立，T0～T3 問卷連結已產生。' : searchParams.saved && searchParams.saved !== '1' ? `團報已儲存（${searchParams.saved} 位）。` : '修改已儲存。'}
        </div>
      )}

      <h2 className="mb-3 text-[21px]">團報狀況</h2>
      <RegistrationTable eventId={e.id} regs={regs} regions={regions.filter((r) => r.active).map((r) => ({ id: r.id, code: r.code, name: r.name, area: r.area }))} />

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <Card title="活動與團報設定">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {facts.map(([k, v]) => (
              <div key={k} className="border-b border-line pb-2"><dt className="text-[14px] text-ink-mute">{k}</dt><dd className="text-[16px] font-bold text-ink">{v}</dd></div>
            ))}
          </dl>
        </Card>
        <Card title="團報須知">
          {info.notes ? <p className="whitespace-pre-line leading-relaxed text-ink-soft">{info.notes}</p> : <p className="text-ink-mute">尚未填寫團報須知。</p>}
          {info.need_shirt && info.has_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/v1/region-events/${e.id}/size-image?v=${info.image_v}`} alt="活動服尺寸參考圖" className="mt-4 max-h-[240px] rounded-xl border border-line object-contain" />
          )}
        </Card>
      </div>

      <h2 className="mb-3 mt-8 text-[21px]">問卷週期與回收</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {STAGES.map((s) => {
          const st = e.stages[s];
          const denom = s === 'T0' ? e.expected_count : e.counts.T0;
          const path = `/survey/${e.id}/${s}`;
          return (
            <div key={s} className="card p-5">
              <div className="flex items-center justify-between"><b className="text-[17px]">{STAGE_META[s].label}</b><LockBadge state={st.state} /></div>
              <p className="mt-1 text-[14px] text-ink-mute">{st.opensOn ? `${fmtDate(st.opensOn)} 起` : '建立即開放'} ～ {fmtDate(st.closesOn)}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/v1/qr?path=${encodeURIComponent(path)}`} alt={`${s} 問卷 QR Code`} className="mx-auto my-3 h-36 w-36" />
              <Progress value={e.counts[s]} max={denom} tone={s === 'T0' ? 'gold' : 'sprout'} />
              <div className="mt-2 flex items-center justify-between text-[14px]">
                <span>{e.counts[s]} / {denom} 份</span>
                <Link href={path} target="_blank" className="inline-flex items-center gap-1 font-bold text-forest hover:underline">開啟問卷<ExternalLink className="h-3.5 w-3.5" /></Link>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
