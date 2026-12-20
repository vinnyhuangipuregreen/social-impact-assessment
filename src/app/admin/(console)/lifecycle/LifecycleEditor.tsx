'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BellOff, BellRing, CalendarRange, RotateCcw, Save } from 'lucide-react';
import { api } from '@/lib/client';
import { DEFAULT_LIFECYCLE, dayText, normalizeLifecycle, stageDesc, validateLifecycle, type Lifecycle, type StageCycle } from '@/lib/lifecycle';
import { STAGES, type Stage } from '@/lib/types';
import { addDays, cn, fmtDate } from '@/lib/util';

const COLOR: Record<Stage, string> = { T0: '#8CC63F', T1: '#4F9A12', T2: '#2A7A22', T3: '#0B5D27' };

function DayField({ label, value, onChange, error, hint }: { label: string; value: number; onChange: (v: number) => void; error?: string; hint: string }) {
  return (
    <div>
      <label className="label text-[15px]">{label}</label>
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[15px] text-ink-soft">第</span>
        <input type="number" step={1} className={cn('input min-h-[46px] text-center tabular-nums', error && 'border-red-400')} value={value}
          onChange={(e) => onChange(e.target.value === '' ? 0 : Math.round(Number(e.target.value)))} />
        <span className="shrink-0 text-[15px] text-ink-soft">天</span>
      </div>
      {error ? <p className="err">{error}</p> : <p className="hint">{hint}</p>}
    </div>
  );
}

export function LifecycleEditor({ initial, today, pending }: { initial: Lifecycle; today: string; pending: number }) {
  const router = useRouter();
  const [c, setC] = useState<Lifecycle>(initial);
  const [sample, setSample] = useState(today);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [serverErr, setServerErr] = useState<Record<string, string>>({});

  const errors = useMemo(() => ({ ...validateLifecycle(c), ...serverErr }), [c, serverErr]);
  const dirty = JSON.stringify(c) !== JSON.stringify(initial);
  const setStage = (s: Stage, patch: Partial<StageCycle>) => {
    setServerErr({}); setMsg(null);
    setC({ ...c, stages: { ...c.stages, [s]: { ...c.stages[s], ...patch } } });
  };

  // 時間軸範圍
  const min = Math.min(-14, c.stages.T0.close, c.stages.T1.open ?? 0) - 7;
  const max = Math.max(...STAGES.map((s) => c.stages[s].close)) + 10;
  const pos = (d: number) => `${((d - min) / (max - min)) * 100}%`;

  async function save() {
    setBusy(true); setMsg(null);
    const r = await api<{ rescheduled: number; cancelled: number }>('/api/v1/admin/lifecycle', 'PUT', c);
    setBusy(false);
    if (!r.ok) { setServerErr(r.error.fields ?? {}); return setMsg({ ok: false, text: r.error.message }); }
    setMsg({ ok: true, text: `已儲存並同步到前台。重新排程推播 ${r.data.rescheduled} 筆${r.data.cancelled ? `、取消 ${r.data.cancelled} 筆` : ''}。` });
    router.refresh();
  }

  const hasErr = Object.keys(errors).length > 0;

  return (
    <div className="space-y-6">
      {/* 時間軸預覽 */}
      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[19px]"><CalendarRange className="h-5 w-5 text-forest" />生命週期時間軸</h2>
          <span className="text-[14px] text-ink-mute">以活動日為第 0 天</span>
        </div>
        <div className="relative pb-8 pt-2">
          {STAGES.map((s) => {
            const st = c.stages[s];
            const from = st.open ?? min + 3;
            const ok = st.close >= from;
            return (
              <div key={s} className="relative mb-2 h-10 rounded-lg bg-canvas">
                {ok && (
                  <div className="absolute inset-y-1 flex items-center overflow-hidden rounded-md px-2 text-[14px] font-bold text-white"
                    style={{ left: pos(from), width: `max(2.5rem, calc(${pos(st.close + 1)} - ${pos(from)}))`, background: COLOR[s] }}
                    title={`${s} ${st.name}：${st.open === null ? '建立活動起' : dayText(st.open)} ～ ${dayText(st.close)}`}>
                    <span className="truncate">{s} {st.short}</span>
                  </div>
                )}
              </div>
            );
          })}
          <div className="absolute bottom-6 top-0 w-0.5 bg-gold" style={{ left: pos(0) }} />
          <div className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-[13px] font-bold text-gold-700" style={{ left: pos(0) }}>活動日</div>
          {[c.stages.T2.open ?? 0, c.stages.T3.open ?? 0].map((d) => (
            <div key={d} className="absolute bottom-0 -translate-x-1/2 text-[13px] text-ink-mute" style={{ left: pos(d) }}>+{d}</div>
          ))}
        </div>
      </section>

      {/* 四階段設定 */}
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {STAGES.map((s) => {
          const st = c.stages[s];
          const len = st.close - (st.open ?? 0) + 1;
          return (
            <section key={s} className="card overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 text-white" style={{ background: COLOR[s] }}>
                <b className="text-[18px]">{s}</b>
                <span className="text-[14px] text-white/90">{s === 'T0' ? '報名即填' : `開放 ${len > 0 ? len : '—'} 天`}</span>
              </div>
              <div className="grid gap-4 p-5">
                <div className="grid grid-cols-[1.4fr_1fr] gap-3">
                  <div>
                    <label className="label text-[15px]">階段名稱</label>
                    <input className="input min-h-[46px]" maxLength={20} value={st.name} onChange={(e) => setStage(s, { name: e.target.value })} />
                    {errors[`${s}.name`] && <p className="err">{errors[`${s}.name`]}</p>}
                  </div>
                  <div>
                    <label className="label text-[15px]">簡稱</label>
                    <input className="input min-h-[46px]" maxLength={10} value={st.short} onChange={(e) => setStage(s, { short: e.target.value })} />
                    {errors[`${s}.short`] && <p className="err">{errors[`${s}.short`]}</p>}
                  </div>
                </div>
                {s === 'T0' ? (
                  <div className="rounded-xl bg-canvas px-4 py-3 text-[15px] text-ink-soft">開放：分會建立活動後立即開放（報名表）</div>
                ) : (
                  <DayField label="開放日（解鎖）" value={st.open ?? 0} onChange={(v) => setStage(s, { open: v })} error={errors[`${s}.open`]} hint={dayText(st.open ?? 0)} />
                )}
                <DayField label="截止日" value={st.close} onChange={(v) => setStage(s, { close: v })} error={errors[`${s}.close`]} hint={dayText(st.close)} />
                {s !== 'T0' && (
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border-2 border-line px-4 py-3">
                    <span className="flex items-center gap-2 font-bold">
                      {st.notify ? <BellRing className="h-5 w-5 text-forest" /> : <BellOff className="h-5 w-5 text-ink-mute" />}開放當天推播提醒
                    </span>
                    <input type="checkbox" className="h-5 w-5 accent-[#0B5D27]" checked={st.notify} onChange={(e) => setStage(s, { notify: e.target.checked })} />
                  </label>
                )}
                <p className="rounded-lg bg-sprout-50 px-3 py-2 text-[14px] text-forest">前台顯示：{stageDesc(s, c)}</p>
              </div>
            </section>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        {/* 推播時間 */}
        <section className="card p-5 sm:p-6">
          <h2 className="mb-3 text-[19px]">推播時間</h2>
          <label className="label text-[15px]" htmlFor="hour">每個階段開放當天幾點發送（台北時間）</label>
          <select id="hour" className="input min-h-[46px]" value={c.remindHour} onChange={(e) => { setMsg(null); setC({ ...c, remindHour: Number(e.target.value) }); }}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
          </select>
          <p className="hint">目前有 {pending} 筆待發送推播，儲存後會依新設定重新排程。已送出或已填答的不受影響。</p>
        </section>

        {/* 實際日期試算 */}
        <section className="card p-5 sm:p-6">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-[19px]">日期試算</h2>
            <div className="flex items-center gap-2">
              <label htmlFor="sample" className="text-[15px] font-bold">若活動日為</label>
              <input id="sample" type="date" className="input min-h-[42px] w-auto" value={sample} onChange={(e) => setSample(e.target.value || today)} />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="table-base min-w-[460px]">
              <thead><tr><th>階段</th><th>開放</th><th>截止</th><th>推播</th></tr></thead>
              <tbody>
                {STAGES.map((s) => {
                  const st = c.stages[s];
                  return (
                    <tr key={s}>
                      <td><span className="mr-2 inline-block h-3 w-3 rounded-sm align-middle" style={{ background: COLOR[s] }} /><b>{s}</b> {st.name}</td>
                      <td className="tabular-nums">{st.open === null ? '建立活動起' : fmtDate(addDays(sample, st.open))}</td>
                      <td className="tabular-nums">{fmtDate(addDays(sample, st.close))}</td>
                      <td className="tabular-nums">{s === 'T0' || !st.notify ? '—' : `${fmtDate(addDays(sample, st.open ?? 0))} ${String(c.remindHour).padStart(2, '0')}:00`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 p-4 shadow-lg backdrop-blur">
        <div className={cn('text-[15px] font-bold', msg ? (msg.ok ? 'text-sprout-700' : 'text-red-700') : hasErr ? 'text-red-700' : 'text-ink-mute')}>
          {msg?.text ?? (hasErr ? '有欄位設定不合理，請先修正紅字' : dirty ? '有尚未儲存的變更' : '目前設定已生效')}
        </div>
        <div className="flex gap-2">
          <button className="btn-outline btn-sm" onClick={() => { setServerErr({}); setMsg(null); setC(normalizeLifecycle(DEFAULT_LIFECYCLE)); }}>
            <RotateCcw className="h-4 w-4" />還原預設（0／90／180 天）
          </button>
          <button className="btn-primary btn-sm" disabled={busy || hasErr || !dirty} onClick={save}><Save className="h-4 w-4" />{busy ? '儲存中…' : '儲存並同步前台'}</button>
        </div>
      </div>
    </div>
  );
}
