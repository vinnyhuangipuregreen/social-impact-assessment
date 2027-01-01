import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Download, ExternalLink, Lock, MessageCircle, Printer } from 'lucide-react';
import { getBranchSession, requestOrigin } from '@/lib/auth';
import { getEvent } from '@/services/events';
import { Card, LockBadge, Notice, PageHeader, PhaseBadge, Progress } from '@/components/ui';
import { CopyButton } from '@/components/ClientBits';
import { STAGES, STAGE_META } from '@/lib/types';
import { fmtDate, fmtMoney } from '@/lib/util';
import { listRebindNeeded, rebindTarget } from '@/services/notifications';
import { rebindNoticeText } from '@/lib/rebind';
import { BranchEventActions } from '@/components/BranchEventActions';

export const dynamic = 'force-dynamic';

export default async function BranchEventPage({ params, searchParams }: { params: { id: string }; searchParams: { created?: string; saved?: string } }) {
  const s = await getBranchSession();
  const e = await getEvent(params.id);
  if (e && e.id !== params.id) redirect(`/branch/events/${e.id}`);
  if (!e || !s || e.branch_id !== s.sub) notFound();
  const origin = requestOrigin();
  const rebind = await listRebindNeeded(e.id);
  const rt = rebindTarget(e.stages);
  const rebindText = rt.stage ? rebindNoticeText({ eventName: e.name, url: `${origin}/survey/${e.id}/${rt.stage}`, opensOn: rt.opensOn }) : '';
  return (
    <div className="container-page py-10">
      <Link href="/branch" className="btn-ghost btn-sm mb-4"><ArrowLeft className="h-4 w-4" />回到分會籌備專區</Link>
      <PageHeader eyebrow={e.id} title={e.name}
        desc={<span className="inline-flex flex-wrap items-center gap-2"><PhaseBadge phase={e.phase} />{e.branch_code} {e.branch_name}（{e.region_name}）· {e.type} · {fmtDate(e.event_date)} · {[e.city, e.district].filter(Boolean).join(' ') || e.location || '地點未填'} · 預估 {e.expected_count} 人 · 投入 {fmtMoney(e.budget)}</span>}
        action={<div className="flex flex-col items-end gap-2">
          <Link href={`/branch/events/${e.id}/poster`} className="btn-gold"><Printer className="h-5 w-5" />列印 T1 現場海報</Link>
          <BranchEventActions id={e.id} name={e.name} responses={STAGES.reduce((a, st) => a + e.counts[st], 0)} view={false} redirect="/branch" />
        </div>} />
      {searchParams.saved && <div className="mb-6"><Notice tone="ok">修改已儲存。</Notice></div>}
      {searchParams.created && <div className="mb-6"><Notice tone="ok">🎉 活動申請成功！4 份問卷連結已產生，請將 T0 報名表連結分享給報名者。</Notice></div>}
      {rebind.length > 0 && rebindText && (
        <div className="mb-6">
          <Card title={<span className="flex items-center gap-2"><MessageCircle className="h-5 w-5 text-gold-700" />需要重新綁定 LINE 的參加者（{rebind.length}）</span>}
            subtitle="這些參加者目前沒有綁定 LINE，系統的問卷提醒送不到。請聯絡本人，把通知文字轉給他；完成綁定後系統會自動補發。"
            action={<CopyButton text={rebindText} label="複製通知文字" />}>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead><tr><th>手機</th><th>姓名</th><th>狀態</th><th>待收提醒</th></tr></thead>
                <tbody>
                  {rebind.map((r) => (
                    <tr key={r.participant_id}>
                      <td className="whitespace-nowrap font-mono font-bold">{r.phone_masked}</td>
                      <td className="whitespace-nowrap">{r.name || '—'}</td>
                      <td className="whitespace-nowrap"><span className={r.was_reset ? 'badge bg-gold-50 text-gold-700' : 'badge bg-gray-100 text-ink-mute'}>{r.was_reset ? '已解除綁定' : '尚未綁定'}</span></td>
                      <td className="whitespace-nowrap">{r.stages}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
      {e.description && (
        <div className="mb-6"><Card title="活動內容"><p className="whitespace-pre-line leading-relaxed text-ink-soft">{e.description}</p></Card></div>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        {STAGES.map((st) => {
          const status = e.stages[st];
          const path = `/survey/${e.id}/${st}`;
          const url = `${origin}${path}`;
          const denom = st === 'T0' ? e.expected_count : e.counts.T0;
          return (
            <Card key={st} title={<span className="flex items-center gap-2">{STAGE_META[st].label}<LockBadge state={status.state} /></span>}
              subtitle={status.opensOn ? `開放期間 ${fmtDate(status.opensOn)} ～ ${fmtDate(status.closesOn)}` : `即日起 ～ ${fmtDate(status.closesOn)}`}>
              <div className="flex gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/v1/qr?path=${encodeURIComponent(path)}`} alt={`${st} QR Code`} className="h-28 w-28 shrink-0 rounded-lg border border-line" />
                <div className="min-w-0 flex-1">
                  <div className="break-all rounded-lg bg-canvas px-3 py-2 font-mono text-[14px] text-ink-soft">{url}</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <CopyButton text={url} />
                    <a className="btn-outline btn-sm" href={`/api/v1/qr?path=${encodeURIComponent(path)}&format=png`}><Download className="h-4 w-4" />QR 圖檔</a>
                    <a className="btn-ghost btn-sm" href={path} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />預覽</a>
                  </div>
                </div>
              </div>
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-[15px]"><span className="text-ink-soft">回收進度</span><b>{e.counts[st]} / {denom} 份</b></div>
                <Progress value={e.counts[st]} max={denom} tone={st === 'T0' ? 'gold' : 'sprout'} />
              </div>
              {status.state === 'locked' && <p className="mt-3 flex items-center gap-1.5 text-[15px] text-gold-700"><Lock className="h-4 w-4" />{status.daysUntilOpen} 天後自動解鎖，系統將推播通知參加者</p>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
