'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calculator, ChevronDown, ChevronUp, History, Save } from 'lucide-react';
import { api } from '@/lib/client';
import { ROLE_LABEL } from '@/lib/types';
import { cn, fmtDateTime, fmtMoney, fmtNum } from '@/lib/util';
import type { EventReport } from '@/services/event-admin';

type S = EventReport['sroi'];

const money = (n: number) => fmtMoney(Math.round(n));
const ratio = (n: number | null) => (n === null ? '待補' : `1 : ${n.toFixed(2)}`);
const signed = (n: number | null | undefined, d = 0) => (n === null || n === undefined ? '—' : `${n > 0 ? '+' : ''}${fmtNum(n, d)}`);

const STATUS: Record<string, { t: string; c: string }> = {
  ok: { t: '已計算', c: 'bg-sprout-50 text-forest' }, pending: { t: '參數待補', c: 'bg-gold-50 text-[#7a5d0f]' },
  nodata: { t: '無資料', c: 'bg-canvas text-ink-mute' }, unlinked: { t: '未連結題目', c: 'bg-red-50 text-red-700' },
};
function Badge({ s }: { s: string }) {
  const x = STATUS[s] ?? STATUS.nodata;
  return <span className={cn('whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-bold', x.c)}>{x.t}</span>;
}
function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'gold' | 'forest' }) {
  return (
    <div className={cn('rounded-2xl border p-4', tone === 'gold' ? 'border-gold-100 bg-gold-50/60' : tone === 'forest' ? 'border-sprout/30 bg-sprout-50/60' : 'border-line bg-white')}>
      <div className="text-[13px] text-ink-mute">{label}</div>
      <div className="mt-1 text-[22px] font-black tabular-nums text-ink sm:text-[26px]">{value}</div>
      {sub && <div className="mt-0.5 text-[13px] text-ink-mute">{sub}</div>}
    </div>
  );
}

export function SroiPanel({ sroi, saveUrl, who }: { sroi: S; saveUrl?: string; who: Map<string, string> }) {
  const router = useRouter();
  const r = sroi.result;
  const ind = useMemo(() => new Map(sroi.indicators.map((i) => [i.id, i])), [sroi.indicators]);
  const valued = r.indicators.filter((x) => x.treatment === 'value');
  const others = r.indicators.filter((x) => x.treatment !== 'value' && x.id !== 'INPUT');
  const manualIds = r.indicators.filter((x) => x.method === 'manual').map((x) => x.id);
  const optional = sroi.typeIndicators.filter((id) => !ind.get(id)?.system);

  const [form, setForm] = useState(() => ({
    actual_count: sroi.input.actual_count === null ? '' : String(sroi.input.actual_count),
    extra_cadre_hours: sroi.input.extra_cadre_hours ? String(sroi.input.extra_cadre_hours) : '',
    manual: Object.fromEntries(manualIds.map((id) => [id, sroi.input.manual[id] === null || sroi.input.manual[id] === undefined ? '' : String(sroi.input.manual[id])])) as Record<string, string>,
    disabled: sroi.input.disabled,
  }));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showPeople, setShowPeople] = useState(false);

  async function save() {
    if (!saveUrl) return;
    setBusy(true);
    const res = await api(saveUrl, 'PUT', {
      actual_count: form.actual_count, extra_cadre_hours: form.extra_cadre_hours || 0,
      manual: Object.fromEntries(Object.entries(form.manual).map(([k, v]) => [k, v])), disabled: form.disabled,
    });
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: res.error.fields ? Object.values(res.error.fields).join('、') : res.error.message });
    setMsg({ ok: true, text: '已儲存，SROI 已依最新填報重算。' });
    router.refresh();
  }

  const dispIds = valued.map((x) => x.id);
  return (
    <section className="card p-5 sm:p-6" aria-label="SROI 社會投資報酬">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[19px]"><Calculator className="h-5 w-5 text-forest" />SROI 社會投資報酬</h2>
          <p className="mt-1 text-[14px] text-ink-mute">依「問卷參數設定」第 {sroi.version} 版（{fmtDateTime(sroi.versionAt)}）即時計算；設定變更時自動重算。</p>
        </div>
        <div className="flex flex-wrap gap-2 text-[13px] font-bold">
          {r.provisional && <span className="rounded-full bg-gold-50 px-3 py-1 text-[#7a5d0f]">折減率暫定：SROI 僅供總部參考</span>}
          <span className={cn('rounded-full px-3 py-1', r.thresholds.webOk ? 'bg-sprout-50 text-forest' : 'bg-canvas text-ink-mute')}>網站公開門檻 {r.M}／{r.thresholds.web} 人{r.thresholds.webOk ? ' ✓' : '（資料累積中）'}</span>
          <span className={cn('rounded-full px-3 py-1', r.thresholds.reportOk ? 'bg-sprout-50 text-forest' : 'bg-canvas text-ink-mute')}>正式報告門檻 {r.M}／{r.thresholds.report} 人{r.thresholds.reportOk ? ' ✓' : ''}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Tile label="第 1 年社會價值" value={money(r.v1)} sub="扣除折減後" tone="forest" />
        <Tile label="總投入" value={money(r.investment.total)} sub={`支出 ${money(r.investment.budget)}＋幹部 ${fmtNum(r.investment.cadreHours + r.investment.extraHours, 1)} 小時`} />
        <Tile label="第 1 年 SROI" value={ratio(r.sroi1)} sub="不折現" tone="gold" />
        {r.forecast
          ? <Tile label={`${r.capYears} 年預測型 SROI`} value={ratio(r.sroiForecast)} sub={`現值 ${money(r.pv)}，折現率 ${sroi.global.discountRate}%`} tone="gold" />
          : <Tile label="效益年限上限" value={`${r.capYears} 年`} sub="本活動類型只列第 1 年" />}
        <Tile label="淨社會價值（第 1 年）" value={money(r.net1)} sub="社會價值 − 總投入" />
        <Tile label="有效配對 M／參加 N" value={`${r.M}／${r.N}`} sub={`配對率 ${r.N ? fmtNum((r.M / r.N) * 100, 1) : 0}%${r.nSource === 't0' ? '・N 暫以 T0 人數計' : ''}`} />
      </div>

      {/* 計價成果 */}
      <h3 className="mb-2 mt-6 text-[17px]">計價成果（分子）</h3>
      <div className="overflow-x-auto">
        <table className="table-base min-w-[900px]">
          <thead><tr><th>成果指標</th><th className="text-right">有效配對</th><th className="text-right">進步／退步／持平</th><th className="text-right">第 1 年淨數量</th><th className="text-right">單價</th><th className="text-right">K 值</th><th className="text-right">第 1 年價值</th>{r.forecast && <th className="text-right">{r.capYears} 年現值</th>}<th>狀態</th></tr></thead>
          <tbody>
            {valued.map((x) => (
              <tr key={x.id}>
                <td><b>{x.id}</b> {x.name}<div className="text-[13px] text-ink-mute">{x.unit}</div></td>
                <td className="text-right tabular-nums">{x.n}</td>
                <td className="text-right tabular-nums">{x.up ?? 0}／{x.down ?? 0}／{x.zero ?? 0}</td>
                <td className="text-right font-bold tabular-nums">{signed(x.netQty, x.method === 'hours' ? 1 : 0)}{!!x.pendingYears && <div className="text-[12px] font-normal text-[#7a5d0f]">另 {x.pendingYears} 人年限待補</div>}</td>
                <td className="text-right tabular-nums">{x.price ? money(x.price) : '待補'}</td>
                <td className="text-right tabular-nums">{x.k !== undefined ? x.k.toFixed(4) : '—'}</td>
                <td className="text-right font-bold tabular-nums">{x.status === 'pending' ? '—' : money(x.v1 ?? 0)}</td>
                {r.forecast && <td className="text-right tabular-nums">{x.status === 'pending' ? '—' : money(x.pv ?? 0)}</td>}
                <td><Badge s={x.status} />{x.note && <div className="mt-1 text-[12px] text-ink-mute">{x.note}</div>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.forecast && (
        <div className="mt-3 overflow-x-auto">
          <table className="table-base min-w-[560px]">
            <thead><tr><th>年度</th><th className="text-right">計價淨數量合計</th><th className="text-right">年度價值 Vt</th><th className="text-right">現值 Vt ÷ (1＋r)^t</th></tr></thead>
            <tbody>{r.yearTotals.map((y) => <tr key={y.t}><td>第 {y.t} 年</td><td className="text-right tabular-nums">{fmtNum(y.q, 1)}</td><td className="text-right tabular-nums">{money(y.value)}</td><td className="text-right tabular-nums">{money(y.pv)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <p className="hint mt-2">K＝(1−無謂損失)×(1−歸因於他人)×(1−替代效果)；V(p,t)＝淨數量 × 單價 × K × (1−年衰減)^(t−1)。量表期末比 T0 增減 {sroi.global.improveThreshold} 分以上才記進步（退步）1 人；義工時數差 × {sroi.global.volMonths} 個月。</p>

      {/* 非計價成果 */}
      <h3 className="mb-2 mt-6 text-[17px]">只看分數、只計數量與環境帳（不計入 SROI）</h3>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {others.map((x) => (
          <div key={x.id} className="rounded-2xl border border-line p-4">
            <div className="flex items-start justify-between gap-2"><div><b>{x.id}</b> {x.name}</div><Badge s={x.status} /></div>
            <div className="mt-2 text-[15px]">
              {x.method === 'mean' && (x.mean ? <>平均分數 <b className="tabular-nums">{x.mean.b.toFixed(2)} → {x.mean.e.toFixed(2)}</b>（{x.n} 人）</> : '尚無有效配對')}
              {x.method === 'days' && (x.env ? <>淨增蔬食 <b className="tabular-nums">{fmtNum(x.env.days, 1)}</b> 天，推估減碳 <b className="tabular-nums">{fmtNum(x.env.kg / 1000, 3)}</b> 公噸 CO₂e（{x.n} 人，情境推估）</> : '—')}
              {x.method === 'threshold' && <>新增達標 <b>{x.gained ?? 0}</b> 人；轉為未達標 <b>{x.lost ?? 0}</b> 人（{x.n} 人）</>}
              {x.method === 'rise' && <>上升 <b>{x.gained ?? 0}</b> 人（{x.n} 人，與 A3 共用答案，不另計價）</>}
              {x.method === 'reference' && (x.ref ? <>參考平均 <b className="tabular-nums">{x.ref.avg === null ? '—' : `${fmtNum(x.ref.avg * 100, 1)}%`}</b>（{x.ref.answered} 人填答、{x.ref.valid} 筆有效）</> : '—')}
              {x.method === 'duration' && <>平均效益年限 <b>{x.mean ? x.mean.e : '—'}</b> 年（{x.n} 人）</>}
              {x.method === 'manual' && <>分會填報 <b className="tabular-nums">{x.manual === null || x.manual === undefined ? '未填' : fmtNum(x.manual, 2)}</b> {x.unit}</>}
            </div>
            {x.note && x.method !== 'manual' && <div className="mt-1 text-[13px] text-ink-mute">{x.note}</div>}
          </div>
        ))}
      </div>

      {/* 填報 */}
      {saveUrl && (
        <div className="mt-6 rounded-2xl bg-canvas/70 p-4 sm:p-5">
          <h3 className="mb-3 text-[17px]">分會填報（影響投入、門檻與人工成果）</h3>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div><label className="label" htmlFor="sroi-n">實際參加人數 N</label>
              <input id="sroi-n" className="input" inputMode="numeric" value={form.actual_count} onChange={(e) => setForm({ ...form, actual_count: e.target.value })} placeholder={`未填時以 T0 人數 ${r.t0} 計`} /></div>
            <div><label className="label" htmlFor="sroi-h">補登幹部服務時數</label>
              <input id="sroi-h" className="input" inputMode="decimal" value={form.extra_cadre_hours} onChange={(e) => setForm({ ...form, extra_cadre_hours: e.target.value })} placeholder="未填 T1 的幹部時數合計" />
              <p className="hint mt-1">T1 已填 {fmtNum(r.investment.cadreHours, 1)} 小時，不重複加計。</p></div>
            {manualIds.map((id) => (
              <div key={id}><label className="label" htmlFor={`sroi-m-${id}`}>{id} {ind.get(id)?.name}（{ind.get(id)?.unit}）</label>
                <input id={`sroi-m-${id}`} className="input" inputMode="decimal" value={form.manual[id] ?? ''} onChange={(e) => setForm({ ...form, manual: { ...form.manual, [id]: e.target.value } })} /></div>
            ))}
          </div>
          {optional.length > 0 && (
            <fieldset className="mt-4">
              <legend className="label">本場適用的成果（可取消不適用項目，不能新增或修改單價、折減率）</legend>
              <div className="flex flex-wrap gap-2">
                {optional.map((id) => {
                  const on = !form.disabled.includes(id);
                  return (
                    <label key={id} className={cn('flex cursor-pointer items-center gap-2 rounded-xl border-2 px-3 py-1.5 text-[15px]', on ? 'border-forest bg-white' : 'border-line bg-white text-ink-mute line-through')}>
                      <input type="checkbox" checked={on} onChange={() => setForm({ ...form, disabled: on ? [...form.disabled, id] : form.disabled.filter((x) => x !== id) })} />
                      {id} {ind.get(id)?.name}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="btn-primary btn-sm" onClick={save} disabled={busy}><Save className="h-4 w-4" />{busy ? '儲存中…' : '儲存填報'}</button>
            {sroi.input.updated_at && <span className="text-[13px] text-ink-mute">最後填報：{fmtDateTime(sroi.input.updated_at)}</span>}
            {msg && <span className={cn('text-[15px] font-bold', msg.ok ? 'text-forest' : 'text-red-700')}>{msg.text}</span>}
          </div>
        </div>
      )}

      {/* 個人配對明細 */}
      <div className="mt-6">
        <button className="btn-outline btn-sm" onClick={() => setShowPeople(!showPeople)} aria-expanded={showPeople}>
          {showPeople ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}每位填寫者的配對與計算明細（{r.persons.length} 人）
        </button>
        {showPeople && (
          <div className="mt-3 overflow-x-auto">
            <table className="table-base min-w-[900px]">
              <thead><tr><th>填寫者</th><th>身分</th><th>期末問卷</th><th>效益年限</th>{dispIds.map((id) => <th key={id} className="text-center">{id}</th>)}<th>其他</th></tr></thead>
              <tbody>
                {r.persons.map((p) => (
                  <tr key={p.pid}>
                    <td className="whitespace-nowrap">{who.get(p.pid) ?? p.pid}</td>
                    <td className="whitespace-nowrap">{ROLE_LABEL[p.role]}</td>
                    <td>{p.endStage ?? <span className="text-[13px] text-ink-mute">{p.excluded}</span>}</td>
                    <td className="text-[13px]">{p.years === null ? '待補' : p.endStage ? `${p.years} 年` : '—'}{p.yearsNote && p.endStage && <div className="text-ink-mute">{p.yearsNote}</div>}</td>
                    {dispIds.map((id) => {
                      const it = p.items.find((x) => x.id === id);
                      return <td key={id} className="text-center text-[13px] tabular-nums">{it ? <><b>{signed(it.delta, 1)}</b><div className="text-ink-mute">{it.b ?? '缺'} → {it.e ?? '缺'}</div></> : '—'}</td>;
                    })}
                    <td className="text-[13px] text-ink-soft">
                      {p.items.filter((x) => !dispIds.includes(x.id)).map((x) => `${x.id} ${x.b ?? '缺'}→${x.e ?? '缺'}${x.delta !== null ? `（${signed(x.delta, 1)}）` : ''}`).join('；') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {r.anomalies.length > 0 && (
        <details className="mt-4 rounded-xl border border-gold-100 bg-gold-50/60 p-3 text-[14px]">
          <summary className="cursor-pointer font-bold text-[#7a5d0f]">資料異常 {r.anomalies.length} 筆（保留原答，不自動補 0）</summary>
          <ul className="mt-2 list-disc pl-5">{r.anomalies.map((a) => <li key={a}>{a}</li>)}</ul>
        </details>
      )}

      {sroi.history.length > 0 && (
        <div className="mt-6">
          <h3 className="mb-2 flex items-center gap-2 text-[17px]"><History className="h-4 w-4" />運算邏輯變更歷程</h3>
          <div className="overflow-x-auto">
            <table className="table-base min-w-[640px]">
              <thead><tr><th>版本</th><th>時間</th><th>變更原因</th><th className="text-right">第 1 年 SROI（前 → 後）</th><th className="text-right">第 1 年價值（前 → 後）</th></tr></thead>
              <tbody>
                {sroi.history.map((h) => (
                  <tr key={h.id}>
                    <td>第 {h.id} 版</td><td className="whitespace-nowrap">{fmtDateTime(h.created_at)}</td><td>{h.reason}</td>
                    <td className="text-right tabular-nums">{h.before ? ratio(h.before.sroi1) : '—'} → {h.after ? ratio(h.after.sroi1) : '—'}</td>
                    <td className="text-right tabular-nums">{h.before ? money(h.before.v1) : '—'} → {h.after ? money(h.after.v1) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="hint mt-4">說明：僅計有效配對者（T0 與 T2 或 T3），不推估至未填答者；期末先取 T3、其次 T2，有 T3 而某題缺答時不以 T2 補。SROI 分子為扣除投入前的社會價值。</p>
    </section>
  );
}
