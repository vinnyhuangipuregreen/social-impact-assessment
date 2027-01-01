'use client';
import { createContext, Fragment, useContext, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ChevronDown, ChevronUp, Download, FileSpreadsheet, Search, Users } from 'lucide-react';
import { ROLE_LABEL, STAGES, STAGE_META, type Role, type Stage } from '@/lib/types';
import { cn, fmtDate, fmtDateTime } from '@/lib/util';
import { ParticipantCell } from '@/components/admin/ParticipantCell';
import { ResetLineButton } from '@/components/admin/ResetLineButton';
import type { BindState, EventReport, ReportParticipant } from '@/services/event-admin';
import { SroiPanel } from './SroiPanel';

const COLOR: Record<Stage, string> = { T0: '#8CC63F', T1: '#4F9A12', T2: '#2A7A22', T3: '#0B5D27' };
const BIND_LABEL: Record<BindState, string> = {
  bound: '已綁定 LINE', demo: '示範帳號', pending: '綁定碼待傳送', expired: '綁定碼已過期', none: '未綁定',
};
const BIND_TONE: Record<BindState, string> = {
  bound: 'bg-[#06C755]/12 text-[#047a35] border-[#06C755]/40',
  demo: 'bg-canvas text-ink-mute border-line',
  pending: 'bg-gold-50 text-[#7a5d0f] border-gold-100',
  expired: 'bg-red-50 text-red-700 border-red-200',
  none: 'bg-white text-ink-mute border-line',
};
const NOTIFY_LABEL: Record<string, string> = { pending: '待提醒', sending: '提醒中', sent: '已提醒', failed: '提醒失敗', skipped: '不提醒' };

type Tab = 'all' | Stage;

/** 重設 LINE 綁定完成後的回呼（顯示訊息並重新載入報表） */
const ResetCtx = createContext<(m: { ok: boolean; text: string }) => void>(() => {});
/** 前台分會報表不提供「解除 LINE 綁定」（後台專用） */
const CanResetCtx = createContext(true);

function BindBadge({ s }: { s: BindState }) {
  return <span className={cn('inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[13px] font-bold', BIND_TONE[s])}>{BIND_LABEL[s]}</span>;
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-3 sm:p-4">
      <div className="text-[13px] text-ink-mute sm:text-[14px]">{label}</div>
      <div className="mt-1 text-[22px] font-black tabular-nums text-ink sm:text-[28px]">{value}</div>
      {sub && <div className="text-[13px] text-ink-mute">{sub}</div>}
    </div>
  );
}

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—');

export function ReportView({ report, downloadBase, canReset = true, sroiSaveUrl }: { report: EventReport; downloadBase?: string; canReset?: boolean; sroiSaveUrl?: string }) {
  const router = useRouter();
  const [resetMsg, setResetMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const onReset = (m: { ok: boolean; text: string }) => { setResetMsg(m); if (m.ok) router.refresh(); };
  const { event, schema, participants, stageSummary, bindCount, cycle } = report;
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [role, setRole] = useState<'' | Role>('');
  const [bind, setBind] = useState<'' | BindState>('');
  const [open, setOpen] = useState<string | null>(null);

  const total = participants.length;
  const filtered = useMemo(() => participants.filter((p) => {
    if (tab !== 'all' && !p.responses[tab]) return false;
    if (role && (tab === 'all' ? p.role : p.responses[tab]?.role) !== role) return false;
    if (bind && p.bind.state !== bind) return false;
    if (q) {
      const k = q.replace(/[-\s]/g, '');
      if (!p.phone.replace(/[-*]/g, '').includes(k) && !p.name.includes(q) && !(p.bind.code ?? '').includes(q.toUpperCase())) return false;
    }
    return true;
  }), [participants, tab, q, role, bind]);

  const who = useMemo(() => new Map(participants.map((p) => [p.id, [p.name, p.phone].filter(Boolean).join(' ')])), [participants]);
  const maxCount = Math.max(1, event.expected_count, ...STAGES.map((s) => stageSummary[s].count));
  const dims = schema.dimensions;

  return (
    <div className="space-y-6">
      {/* 下載 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-ink-soft">
          {event.branch_code} {event.branch_name} · {fmtDate(event.event_date)} · 問卷週期 {event.lifecycle_version ? `第 ${event.lifecycle_version} 版` : '系統預設'}
        </p>
        <div className="flex gap-2">
          <a href={`${downloadBase ?? `/api/v1/admin/events/${event.id}/report`}?format=xlsx`} className="btn-primary btn-sm"><FileSpreadsheet className="h-4 w-4" />下載 Excel</a>
          <a href={`${downloadBase ?? `/api/v1/admin/events/${event.id}/report`}?format=csv`} className="btn-outline btn-sm"><Download className="h-4 w-4" />CSV</a>
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <Kpi label="參與人數" value={String(total)} sub={`預估 ${event.expected_count} 人`} />
        <Kpi label="T0 → T1 留存" value={pct(stageSummary.T1.count, stageSummary.T0.count)} sub={`${stageSummary.T1.count} / ${stageSummary.T0.count} 人`} />
        <Kpi label={`T1 → T2 留存`} value={pct(stageSummary.T2.count, stageSummary.T1.count)} sub={`${stageSummary.T2.count} / ${stageSummary.T1.count} 人`} />
        <Kpi label="LINE 綁定率" value={pct(bindCount.bound, total)} sub={`已綁定 ${bindCount.bound} 人`} />
        <Kpi label="綁定碼未完成" value={String(bindCount.pending + bindCount.expired)} sub={`待傳送 ${bindCount.pending}、已過期 ${bindCount.expired}`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* 各週期回收 */}
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 text-[19px]">各問卷週期回收</h2>
          <div className="space-y-3">
            {STAGES.map((s) => {
              const st = event.stages[s];
              const n = stageSummary[s].count;
              return (
                <div key={s}>
                  <div className="mb-1 flex items-baseline justify-between text-[15px]">
                    <span><b>{STAGE_META[s].label}</b> <span className="text-[13px] text-ink-mute">{st.opensOn ? fmtDate(st.opensOn) : '報名即填'}～{fmtDate(st.closesOn)}</span></span>
                    <span className="tabular-nums"><b>{n}</b> 份{stageSummary[s].cadre ? <span className="text-[13px] text-ink-mute">（佛光山幹部 {stageSummary[s].cadre}）</span> : null}</span>
                  </div>
                  <div className="h-7 overflow-hidden rounded-md bg-canvas" title={`${s}：${n} 份`}>
                    <div className="h-full rounded-md" style={{ width: `${Math.max(n ? 2 : 0, (n / maxCount) * 100)}%`, background: COLOR[s] }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="hint mt-3">長條以預估人數 {event.expected_count} 人為基準。</p>
        </section>

        {/* 影響力向度平均 */}
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 text-[19px]">影響力向度平均分數（1～5 分）</h2>
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>向度</th>{STAGES.map((s) => <th key={s} className="text-center">{s}</th>)}</tr></thead>
              <tbody>
                {dims.map((d) => (
                  <tr key={d.key}>
                    <td className="font-bold">{d.label}</td>
                    {STAGES.map((s) => {
                      const v = stageSummary[s].dimAvg[d.key];
                      return (
                        <td key={s} className="text-center tabular-nums">
                          {typeof v === 'number'
                            ? <span className="inline-block min-w-[3.2rem] rounded-md px-2 py-0.5 font-bold" style={{ background: `rgba(101,179,7,${0.10 + ((v - 1) / 4) * 0.45})`, color: '#1E2923' }}>{v.toFixed(2)}</span>
                            : <span className="text-ink-mute">—</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint mt-3">顏色越深代表分數越高；同一向度由 T0 往右看，即可看出參與者的改變。</p>
        </section>
      </div>

      <SroiPanel sroi={report.sroi} who={who} saveUrl={sroiSaveUrl ?? `/api/v1/admin/events/${event.id}/sroi`} />

      {/* 明細 */}
      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap gap-2" role="tablist">
          {(['all', ...STAGES] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setOpen(null); }}
              className={cn('rounded-xl border-2 px-4 py-2 text-[15px] font-bold transition', tab === t ? 'border-forest bg-forest text-white' : 'border-line bg-white text-ink hover:border-sprout')}>
              {t === 'all' ? `追蹤總覽（${total}）` : `${t} ${STAGE_META[t].short}（${stageSummary[t].count}）`}
            </button>
          ))}
        </div>
        <div className="mb-4 grid gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
            <input className="input min-h-[44px] pl-9" placeholder="搜尋手機末碼、姓名或綁定代碼" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="input min-h-[44px]" value={role} onChange={(e) => setRole(e.target.value as '' | Role)}>
            <option value="">全部身分</option><option value="general">一般參加者</option><option value="cadre">佛光山幹部</option>
          </select>
          <select className="input min-h-[44px]" value={bind} onChange={(e) => setBind(e.target.value as '' | BindState)}>
            <option value="">全部綁定狀況</option>
            {(Object.keys(BIND_LABEL) as BindState[]).map((k) => <option key={k} value={k}>{BIND_LABEL[k]}（{bindCount[k]}）</option>)}
          </select>
        </div>
        {resetMsg && (
          <div role="status" className={cn('mb-3 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-[15px]', resetMsg.ok ? 'border-sprout/40 bg-sprout-50 text-forest' : 'border-red-200 bg-red-50 text-red-700')}>
            <span>{resetMsg.text}</span>
            <button type="button" className="shrink-0 text-[14px] underline" onClick={() => setResetMsg(null)}>關閉</button>
          </div>
        )}
        <p className="mb-2 flex items-center gap-1.5 text-[14px] text-ink-mute"><Users className="h-4 w-4" />顯示 {filtered.length} 人</p>

        {filtered.length === 0 ? (
          <p className="rounded-xl bg-canvas p-8 text-center text-ink-mute">{total === 0 ? '這場活動還沒有任何填答。' : '沒有符合條件的填寫者。'}</p>
        ) : (
          <CanResetCtx.Provider value={canReset}><ResetCtx.Provider value={onReset}>
            {tab === 'all'
              ? <OverviewTable rows={filtered} cycleNotify={(s) => cycle.stages[s].notify} />
              : <StageTable stage={tab} rows={filtered} dims={dims} open={open} setOpen={setOpen} />}
          </ResetCtx.Provider></CanResetCtx.Provider>
        )}
      </section>
    </div>
  );
}

function Who({ p }: { p: ReportParticipant }) {
  return <ParticipantCell phone={p.phone} name={p.name} is_fgs={p.is_fgs} fgs_branch={p.fgs_branch} supervisor_area={p.supervisor_area} />;
}

function BindCell({ p }: { p: ReportParticipant }) {
  const onReset = useContext(ResetCtx);
  const canReset = useContext(CanResetCtx);
  return (
    <div className="space-y-1">
      <BindBadge s={p.bind.state} />
      {p.bind.code && (
        <div className="text-[13px] text-ink-mute">
          <span className="font-mono font-bold tracking-wider text-ink">{p.bind.code}</span>
          {p.bind.used_at ? ` · ${fmtDateTime(p.bind.used_at)} 完成` : p.bind.expires_at ? ` · ${fmtDateTime(p.bind.expires_at)} 到期` : ''}
        </div>
      )}
      {canReset && (p.bind.state === 'bound' || p.bind.state === 'demo') && (
        <ResetLineButton participantId={p.id} phone={p.phone} name={p.name} is_fgs={p.is_fgs} fgs_branch={p.fgs_branch} supervisor_area={p.supervisor_area} onDone={onReset} />
      )}
    </div>
  );
}

function OverviewTable({ rows, cycleNotify }: { rows: ReportParticipant[]; cycleNotify: (s: Stage) => boolean }) {
  return (
    <div className="rtable-wrap overflow-x-auto">
      <table className="table-base rtable min-w-[1000px]">
        <thead>
          <tr><th>填寫者</th><th>身分</th><th>LINE 綁定狀況／綁定代碼</th>{STAGES.map((s) => <th key={s} className="text-center">{s} {STAGE_META[s].short}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td><Who p={p} /></td>
              <td className="whitespace-nowrap">{p.role ? ROLE_LABEL[p.role] : '—'}</td>
              <td><BindCell p={p} /></td>
              {STAGES.map((s) => {
                const r = p.responses[s];
                const n = p.notify[s];
                return (
                  <td key={s} className="text-center">
                    {r ? (
                      <div className="inline-flex flex-col items-center">
                        <CheckCircle2 className="h-5 w-5" style={{ color: COLOR[s] }} aria-label="已填寫" />
                        <span className="text-[13px] tabular-nums text-ink-soft">{fmtDateTime(r.submitted_at)}</span>
                      </div>
                    ) : (
                      <div className="text-[13px] text-ink-mute">
                        <div>未填寫</div>
                        {n && s !== 'T0' && cycleNotify(s) && <div>{NOTIFY_LABEL[n.status] ?? n.status} {n.status === 'pending' ? fmtDate(n.scheduled_at.slice(0, 10)) : ''}</div>}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StageTable({ stage, rows, dims, open, setOpen }: {
  stage: Stage; rows: ReportParticipant[]; dims: { key: string; label: string }[]; open: string | null; setOpen: (v: string | null) => void;
}) {
  return (
    <div className="rtable-wrap overflow-x-auto">
      <table className="table-base rtable min-w-[960px]">
        <thead>
          <tr><th>填寫者</th><th>身分</th><th>填寫日期</th><th>LINE 綁定狀況／綁定代碼</th><th>向度分數</th><th className="text-right">填寫內容</th></tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const r = p.responses[stage]!;
            const isOpen = open === p.id;
            return (
              <Fragment key={p.id}>
                <tr className={cn(isOpen && 'bg-sprout-50/60')}>
                  <td><Who p={p} /></td>
                  <td className="whitespace-nowrap">{ROLE_LABEL[r.role]}</td>
                  <td className="whitespace-nowrap tabular-nums">{fmtDateTime(r.submitted_at)}</td>
                  <td><BindCell p={p} /></td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {dims.filter((d) => typeof r.dims[d.key] === 'number').map((d) => (
                        <span key={d.key} className="whitespace-nowrap rounded-md bg-canvas px-2 py-0.5 text-[13px]">{d.label} <b className="tabular-nums">{r.dims[d.key].toFixed(1)}</b></span>
                      ))}
                      {!dims.some((d) => typeof r.dims[d.key] === 'number') && <span className="text-[13px] text-ink-mute">—</span>}
                    </div>
                  </td>
                  <td className="text-right">
                    <button className={cn('btn-sm whitespace-nowrap', isOpen ? 'btn-primary' : 'btn-outline')} onClick={() => setOpen(isOpen ? null : p.id)} aria-expanded={isOpen}>
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}{r.answers.length} 題
                    </button>
                  </td>
                </tr>
                {isOpen && (
                  <tr>
                    <td colSpan={6} className="bg-canvas/60 p-4">
                      <ol className="grid gap-2 md:grid-cols-2">
                        {r.answers.map((a, i) => (
                          <li key={a.id} className="rounded-xl bg-white p-3">
                            <div className="text-[14px] text-ink-mute">{i + 1}. {a.label}</div>
                            <div className={cn('mt-1 whitespace-pre-line text-[16px] font-bold', a.value === '—' ? 'text-ink-mute' : 'text-ink')}>{a.value}</div>
                            {a.rules && a.rules.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[12px]">
                                {a.rules.map((x) => <span key={x} className="rounded-md bg-sprout-50 px-1.5 py-0.5 font-bold text-forest">{x}</span>)}
                                <span className="text-ink-mute">標準值 {a.std === '' || a.std === undefined ? '缺答' : a.std}</span>
                              </div>
                            )}
                          </li>
                        ))}
                      </ol>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
