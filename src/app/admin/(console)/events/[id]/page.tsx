import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ExternalLink } from 'lucide-react';
import { Card, LockBadge, PageHeader, PhaseBadge, Progress } from '@/components/ui';
import { getEvent } from '@/services/events';
import { STAGES, STAGE_META } from '@/lib/types';
import { fmtDate, fmtDateTime, fmtMoney, fmtNum } from '@/lib/util';
import { EventActions } from './EventActions';

export const metadata = { title: '活動內容' };
export const dynamic = 'force-dynamic';

export default async function ViewEvent({ params, searchParams }: { params: { id: string }; searchParams: { created?: string; saved?: string } }) {
  const e = await getEvent(params.id);
  if (!e) notFound();
  if (e.id !== params.id) redirect(`/admin/events/${e.id}`);
  if (e.scope === 'region') redirect(`/admin/region-events/${e.id}`); // 督導區活動有自己的管理頁
  const responses = STAGES.reduce((a, s) => a + e.counts[s], 0);
  const info: [string, string][] = [
    ['活動代碼', e.legacy_id ? `${e.id}（舊代碼 ${e.legacy_id}，仍可使用）` : e.id], ['督導區', e.region_name ?? ''], ['主辦分會', `${e.branch_code} ${e.branch_name}`], ['活動類型', e.type],
    ['活動日期', fmtDate(e.event_date)], ['活動地點', [e.city, e.district].filter(Boolean).join(' ') || e.location || '未填'],
    ['預估參加人數', `${fmtNum(e.expected_count)} 人`], ['投入資源', fmtMoney(e.budget)],
    ['問卷模板', e.template_name ?? ''], ['問卷週期', e.lifecycle_version ? `第 ${e.lifecycle_version} 版` : '系統預設'], ['建立時間', fmtDateTime(e.created_at)],
  ];
  return (
    <>
      <Link href="/admin/events" className="mb-3 inline-flex items-center gap-1 text-[15px] font-bold text-forest hover:underline"><ArrowLeft className="h-4 w-4" />回分會活動管理</Link>
      <PageHeader eyebrow={e.id} title={<span className="flex flex-wrap items-center gap-3">{e.name}<PhaseBadge phase={e.phase} /></span>}
        action={<EventActions id={e.id} name={e.name} responses={responses} />} />
      {(searchParams.created || searchParams.saved) && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl bg-sprout-50 px-5 py-3 font-bold text-forest">
          <CheckCircle2 className="h-5 w-5" />{searchParams.created ? '活動已建立，T0～T3 問卷連結已產生。' : '修改已儲存。'}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <Card title="基本資料">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {info.map(([k, v]) => (
              <div key={k} className="border-b border-line pb-2"><dt className="text-[14px] text-ink-mute">{k}</dt><dd className="text-[16px] font-bold text-ink">{v}</dd></div>
            ))}
          </dl>
        </Card>
        <Card title="活動內容">
          {e.description ? <p className="whitespace-pre-line leading-relaxed text-ink-soft">{e.description}</p> : <p className="text-ink-mute">尚未填寫活動內容。</p>}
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
