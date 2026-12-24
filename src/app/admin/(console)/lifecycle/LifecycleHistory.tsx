'use client';
import { Fragment, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronUp, History, Lock, LockOpen } from 'lucide-react';
import { api } from '@/lib/client';
import { PHASE_LABEL, STAGES, type EventPhase, stageCode } from '@/lib/types';
import { cn, fmtDate, fmtDateTime } from '@/lib/util';
import type { Lifecycle } from '@/lib/lifecycle';

interface Version {
  version: number; config: Lifecycle; locked: boolean; actor: string; summary: string;
  applied_count: number; created_at: string | null; in_use: number;
}
interface Applied {
  id: string; name: string; event_date: string; branch_code: string; branch_name: string;
  prev_version: number; phase_before: string; current_version: number; phase_now: EventPhase;
}

const vName = (v: number) => (v === 0 ? '系統預設' : `第 ${v} 版`);

function CycleCells({ c }: { c: Lifecycle }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {STAGES.map((s) => (
        <span key={s} className="whitespace-nowrap rounded-md bg-canvas px-2 py-0.5 text-[13px] tabular-nums text-ink-soft">
          <b className="text-ink">{stageCode(s)}</b> {c.stages[s].open === null ? '建立' : c.stages[s].open}～{c.stages[s].close}
        </span>
      ))}
    </div>
  );
}

export function LifecycleHistory({ history, current }: { history: Version[]; current: number }) {
  const [open, setOpen] = useState<number | null>(null);
  const [rows, setRows] = useState<Record<number, Applied[]>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState('');

  async function toggle(v: number) {
    if (open === v) return setOpen(null);
    setOpen(v); setErr('');
    if (rows[v]) return;
    setBusy(v);
    const r = await api<Applied[]>(`/api/v1/admin/lifecycle/${v}/events`);
    setBusy(null);
    if (!r.ok) return setErr(r.error.message);
    setRows((m) => ({ ...m, [v]: r.data }));
  }

  return (
    <section id="lifecycle-history" className="card mt-6 scroll-mt-6 p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[19px]"><History className="h-5 w-5 text-forest" />問卷週期異動歷程</h2>
        <p className="text-[14px] text-ink-mute">每次儲存都會產生新版本；點「活動」查看該次異動套用到哪些活動。</p>
      </div>
      <div className="rtable-wrap overflow-x-auto">
        <table className="table-base rtable min-w-[900px]">
          <thead>
            <tr><th>版本</th><th>更新日期</th><th>模式</th><th>週期（活動後第幾天）</th><th className="text-right">套用活動</th><th className="text-right">目前使用中</th><th /></tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <Fragment key={h.version}>
                <tr className={cn(open === h.version && 'bg-sprout-50/60')}>
                  <td className="whitespace-nowrap">
                    <b>{vName(h.version)}</b>
                    {h.version === current && <span className="ml-2 rounded-full bg-forest px-2 py-0.5 text-[12px] font-bold text-white">生效中</span>}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">{h.created_at ? fmtDateTime(h.created_at) : '—'}</td>
                  <td className="whitespace-nowrap">
                    {h.locked
                      ? <span className="inline-flex items-center gap-1 text-forest"><Lock className="h-4 w-4" />鎖定預設值</span>
                      : <span className="inline-flex items-center gap-1 text-gold-700"><LockOpen className="h-4 w-4" />自訂（不檢核）</span>}
                  </td>
                  <td><CycleCells c={h.config} /></td>
                  <td className="text-right tabular-nums">{h.applied_count} 場</td>
                  <td className="text-right tabular-nums">{h.in_use} 場</td>
                  <td className="text-right">
                    <button type="button" className={cn('btn-sm', open === h.version ? 'btn-primary' : 'btn-outline')} onClick={() => toggle(h.version)}>
                      {open === h.version ? <ChevronUp className="h-4 w-4" /> : <CalendarDays className="h-4 w-4" />}活動
                    </button>
                  </td>
                </tr>
                {open === h.version && (
                  <tr>
                    <td colSpan={7} className="bg-canvas/60 p-4">
                      <div className="mb-2 text-[15px] font-bold text-ink">
                        {h.version === 0 ? '目前仍使用系統預設週期的活動' : `${vName(h.version)}異動時，一起套用新週期的活動（當時尚未結案）`}
                      </div>
                      {busy === h.version && <p className="text-ink-mute">讀取中…</p>}
                      {err && <p className="err">{err}</p>}
                      {rows[h.version]?.length === 0 && <p className="text-ink-mute">沒有活動。</p>}
                      {!!rows[h.version]?.length && (
                        <table className="table-base bg-white">
                          <thead>
                            <tr><th>活動</th><th>分會</th><th>活動日</th>{h.version !== 0 && <><th>原週期</th><th>異動時狀態</th></>}<th>目前週期</th><th>目前狀態</th></tr>
                          </thead>
                          <tbody>
                            {rows[h.version].map((e) => (
                              <tr key={e.id}>
                                <td><Link href={`/admin/events?code=${e.branch_code}`} className="font-bold text-forest hover:underline">{e.name}</Link>
                                  <div className="font-mono text-[12px] text-ink-mute">{e.id}</div></td>
                                <td className="whitespace-nowrap">{e.branch_code} {e.branch_name}</td>
                                <td className="whitespace-nowrap tabular-nums">{fmtDate(e.event_date)}</td>
                                {h.version !== 0 && <>
                                  <td className="whitespace-nowrap">{vName(e.prev_version)}</td>
                                  <td className="whitespace-nowrap">{e.phase_before || '—'}</td>
                                </>}
                                <td className="whitespace-nowrap">
                                  {vName(e.current_version)}
                                  {e.current_version !== h.version && <span className="ml-1 text-[12px] text-ink-mute">（已由較新版本取代）</span>}
                                </td>
                                <td className="whitespace-nowrap">{PHASE_LABEL[e.phase_now]}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint mt-3">說明：異動當下「尚未結案」的活動會一起套用新週期；已結案的活動保留原本的週期，報表與時間鎖不受影響。</p>
    </section>
  );
}
