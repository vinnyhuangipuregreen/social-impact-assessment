'use client';
import { TREATMENT_LABEL, type SroiConfig } from '@/lib/sroi-config';
import type { TypeLite } from './SroiSettings';
import { Chip, FieldErr, TREAT_TONE } from './shared';

export function TypesTab({ cfg, setCfg, types, errors }: { cfg: SroiConfig; setCfg: (c: SroiConfig) => void; types: TypeLite[]; errors: Record<string, string> }) {
  const rows = cfg.indicators.filter((i) => !i.system);
  const setType = (key: string, patch: Partial<SroiConfig['types'][string]>) =>
    setCfg({ ...cfg, types: { ...cfg.types, [key]: { ...(cfg.types[key] ?? { capYears: 1, indicators: [] }), ...patch } } });
  const toggle = (key: string, id: string) => {
    const cur = cfg.types[key]?.indicators ?? [];
    const order = cfg.indicators.map((i) => i.id);
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    setType(key, { indicators: next });
  };
  return (
    <section className="card p-5">
      <h2 className="text-[19px]">活動類型 × 成果指標</h2>
      <p className="mb-4 text-[14px] text-ink-mute">勾選各活動類型要計算的成果，並設定效益年限上限。年限上限大於 1 年時，報表另列預測型 SROI（逐年衰減並折現）。效益年限、參考比例與投入成本為系統指標，一律計算。分會可在報表取消不適用項目，但不能新增或修改單價、折減率。</p>
      <div className="overflow-x-auto">
        <table className="table-base min-w-[760px]">
          <thead>
            <tr><th>成果指標</th>{types.map((t) => <th key={t.key} className="text-center">{t.label}</th>)}</tr>
            <tr>
              <th className="text-[13px] font-normal text-ink-mute">效益年限上限（年）</th>
              {types.map((t) => (
                <th key={t.key} className="text-center">
                  <input type="number" min={1} max={10} aria-label={`${t.label} 效益年限上限`} className="input mx-auto min-h-[38px] w-20 py-1 text-center"
                    value={cfg.types[t.key]?.capYears ?? 1} onChange={(e) => setType(t.key, { capYears: Number(e.target.value) })} />
                  <FieldErr msg={errors[`type.${t.key}.capYears`]} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id} className={i.active ? '' : 'opacity-50'}>
                <td><span className="font-mono font-bold">{i.id}</span> {i.name} <Chip tone={TREAT_TONE[i.treatment]} className="ml-1">{TREATMENT_LABEL[i.treatment]}</Chip>{!i.active && <span className="ml-1 text-[12px]">（停用）</span>}</td>
                {types.map((t) => (
                  <td key={t.key} className="text-center">
                    <input type="checkbox" className="h-5 w-5" aria-label={`${t.label} ${i.name}`} checked={cfg.types[t.key]?.indicators.includes(i.id) ?? false} onChange={() => toggle(t.key, i.id)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
