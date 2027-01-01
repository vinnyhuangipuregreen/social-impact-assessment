'use client';
import { GLOBAL_FIELDS, type SroiConfig, type SroiGlobal } from '@/lib/sroi-config';
import { FieldErr } from './shared';

export function GlobalTab({ cfg, setCfg, errors }: { cfg: SroiConfig; setCfg: (c: SroiConfig) => void; errors: Record<string, string> }) {
  const g = cfg.global;
  const set = (k: keyof SroiGlobal, v: SroiGlobal[keyof SroiGlobal]) => setCfg({ ...cfg, global: { ...g, [k]: v } });
  const num = (k: keyof SroiGlobal, label: string, unit: string) => (
    <div key={k}><label className="label" htmlFor={`g-${k}`}>{label}</label>
      <div className="flex items-center gap-2"><input id={`g-${k}`} type="number" className="input min-h-[42px]" value={String(g[k])} onChange={(e) => set(k, Number(e.target.value))} /><span className="shrink-0 text-ink-soft">{unit}</span></div>
      <FieldErr msg={errors[`global.${k}`]} /></div>
  );
  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="mb-3 text-[19px]">運算係數</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {GLOBAL_FIELDS.map((f) => (
            <div key={f.key}><label className="label" htmlFor={`g-${f.key}`}>{f.label}</label>
              <div className="flex items-center gap-2">
                <input id={`g-${f.key}`} type="number" min={f.min} max={f.max} step={f.step} className="input min-h-[42px]" value={String(g[f.key])} onChange={(e) => set(f.key, Number(e.target.value))} />
                <span className="shrink-0 text-ink-soft">{f.unit}</span>
              </div>
              <p className="hint mt-1">{f.help}</p>
              <FieldErr msg={errors[`global.${f.key}`]} />
            </div>
          ))}
          <div><label className="label" htmlFor="g-missing">T3 效益年限缺答</label>
            <select id="g-missing" className="input min-h-[42px]" value={g.missingDuration} onChange={(e) => set('missingDuration', e.target.value as SroiGlobal['missingDuration'])}>
              <option value="pending">標記待補，暫緩該人逐年計價（建議）</option><option value="one">視為 1 年</option>
            </select><p className="hint mt-1">有 T3 卻缺效益年限時（D07），勿自動視為僅有 T2。</p></div>
        </div>
      </section>
      <section className="card p-5">
        <h2 className="mb-1 text-[19px]">公開與報告門檻</h2>
        <p className="mb-3 text-[14px] text-ink-mute">N＝實際參加人數，M＝有效配對人數。門檻＝max(最低人數, min(上限人數, 比例 × N))，比例有小數時向上取整；未達門檻顯示「資料累積中」。</p>
        <div className="grid gap-4 md:grid-cols-3">
          {num('webMin', '網站公開：最低人數', '人')}{num('webMax', '網站公開：上限人數', '人')}{num('webRatio', '網站公開：比例', '%')}
          {num('reportMin', '正式報告：最低人數', '人')}{num('reportMax', '正式報告：上限人數', '人')}{num('reportRatio', '正式報告：比例', '%')}
        </div>
      </section>
    </div>
  );
}
