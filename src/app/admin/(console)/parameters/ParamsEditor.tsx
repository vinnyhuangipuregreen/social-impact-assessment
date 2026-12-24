'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw, Save } from 'lucide-react';
import { api } from '@/lib/client';
import { computeSroi, type SroiEventInput } from '@/lib/sroi';
import type { SroiParams } from '@/lib/types';
import { DEFAULT_SROI_PARAMS } from '@/lib/default-template';
import { cn, fmtMoney, fmtNum } from '@/lib/util';

function NumField({ label, value, onChange, suffix, step = 1, hint }: { label: string; value: number; onChange: (v: number) => void; suffix?: string; step?: number; hint?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="flex items-center gap-2">
        <input type="number" className="input" step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        {suffix && <span className="w-10 shrink-0 font-bold text-ink-soft">{suffix}</span>}
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function ParamsEditor({ initial, inputs }: { initial: SroiParams; inputs: SroiEventInput[] }) {
  const router = useRouter();
  const [p, setP] = useState<SroiParams>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const before = useMemo(() => computeSroi(inputs, initial), [inputs, initial]);
  const after = useMemo(() => computeSroi(inputs, p), [inputs, p]);
  const set = <K extends keyof SroiParams>(k: K, v: SroiParams[K]) => setP({ ...p, [k]: v });
  const factor = (1 - p.deadweight / 100) * (1 - p.displacement / 100) * (1 - p.attribution / 100);

  return (
    <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-6">
        <div className="card p-5">
          <h2 className="mb-1 text-[19px]">各向度權重與財務代理變數（Proxy）</h2>
          <p className="mb-4 text-[15px] text-ink-mute">Proxy：每位參加者在該向度「有成效」時，對應的年度社會價值（NT$）。</p>
          <div className="overflow-x-auto">
            <table className="table-base min-w-[520px]">
              <thead><tr><th>向度</th><th>權重</th><th>Proxy（NT$／人）</th><th className="text-right">有成效／量測</th></tr></thead>
              <tbody>
                {p.dimensions.map((d, i) => {
                  const r = after.dims.find((x) => x.key === d.key);
                  return (
                    <tr key={d.key}>
                      <td><input className="input min-h-[42px]" value={d.label} onChange={(e) => set('dimensions', p.dimensions.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /></td>
                      <td><input type="number" step={0.1} min={0} className="input min-h-[42px] w-24" value={d.weight} onChange={(e) => set('dimensions', p.dimensions.map((x, j) => (j === i ? { ...x, weight: Number(e.target.value) } : x)))} /></td>
                      <td><input type="number" step={100} min={0} className="input min-h-[42px] w-36" value={d.proxy} onChange={(e) => set('dimensions', p.dimensions.map((x, j) => (j === i ? { ...x, proxy: Number(e.target.value) } : x)))} /></td>
                      <td className="text-right tabular-nums">{r?.improved ?? 0} / {r?.measured ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="text-[19px] sm:col-span-2">調整因子</h2>
          <NumField label="無謂損失 Deadweight" suffix="%" value={p.deadweight} onChange={(v) => set('deadweight', v)} hint="即使沒有活動也會發生的改變比例" />
          <NumField label="替代效果 Displacement" suffix="%" value={p.displacement} onChange={(v) => set('displacement', v)} hint="成效取代了其他地方原本的成效" />
          <NumField label="歸因 Attribution" suffix="%" value={p.attribution} onChange={(v) => set('attribution', v)} hint="歸功於其他單位或因素的比例" />
          <NumField label="年衰減 Drop-off" suffix="%" value={p.dropoff} onChange={(v) => set('dropoff', v)} hint="成效每年遞減比例" />
          <NumField label="效益延續年限" suffix="年" value={p.durationYears} onChange={(v) => set('durationYears', Math.max(1, Math.round(v)))} />
          <NumField label="成效判定門檻" suffix="分" step={0.1} value={p.improveThreshold} onChange={(v) => set('improveThreshold', v)} hint="追蹤分數較 T-1 提升達此值才計為有成效" />
          <NumField label="未填預算時每人投入" suffix="元" step={50} value={p.defaultCostPerPerson} onChange={(v) => set('defaultCostPerPerson', v)} />
          <div className="sm:col-span-2"><label className="label">備註</label><input className="input" value={p.note} onChange={(e) => set('note', e.target.value)} /></div>
        </div>
      </div>

      <div className="space-y-4 xl:sticky xl:top-6 xl:self-start">
        <div className="card overflow-hidden">
          <div className="bg-forest p-5 text-white">
            <div className="text-[15px] font-bold text-gold">即時預覽</div>
            <div className="mt-1 text-[40px] font-black">1 : {after.ratio.toFixed(2)}</div>
            <div className="text-white/80">目前已儲存：1 : {before.ratio.toFixed(2)}
              <span className={cn('ml-2 font-bold', after.ratio >= before.ratio ? 'text-sprout-100' : 'text-gold-100')}>{after.ratio >= before.ratio ? '▲' : '▼'} {Math.abs(after.ratio - before.ratio).toFixed(2)}</span>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-px bg-line">
            {[['淨社會價值', fmtMoney(after.totalValue)], ['總投入', fmtMoney(after.totalInvestment)], ['毛價值', fmtMoney(after.grossValue)], ['調整係數', fmtNum(factor, 3)]].map(([k, v]) => (
              <div key={k} className="bg-white p-4"><dt className="text-[14px] text-ink-mute">{k}</dt><dd className="text-[19px] font-black">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div className="card p-5 text-[15px] leading-relaxed text-ink-soft">
          <b className="text-ink">計算公式</b>
          <p className="mt-1">淨價值 = Σ 有成效人數 × Proxy × 權重 × (1−DW) × (1−DP) × (1−AT) × Σ<sub>年</sub>(1−DO)<sup>y</sup></p>
          <p className="mt-1">SROI = 淨價值 ÷ 總投入。有成效＝最近一次追蹤（T2＞T1＞T0）較 T-1 提升 ≥ 門檻。</p>
        </div>
        {msg && <p className={cn('rounded-xl px-4 py-3 font-bold', msg.ok ? 'bg-sprout-50 text-sprout-700' : 'bg-red-50 text-red-700')}>{msg.text}</p>}
        <div className="flex gap-2">
          <button className="btn-outline flex-1" onClick={() => setP(DEFAULT_SROI_PARAMS)}><RotateCcw className="h-5 w-5" />還原預設</button>
          <button className="btn-primary flex-1" disabled={busy} onClick={async () => {
            setBusy(true);
            const r = await api('/api/v1/admin/parameters', 'PUT', p);
            setBusy(false);
            setMsg(r.ok ? { ok: true, text: '已儲存，Dashboard 已依新參數重算。' } : { ok: false, text: r.error.message });
            if (r.ok) router.refresh();
          }}><Save className="h-5 w-5" />{busy ? '儲存中…' : '儲存並重算'}</button>
        </div>
      </div>
    </div>
  );
}
