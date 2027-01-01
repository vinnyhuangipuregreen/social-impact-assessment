'use client';
import { useMemo, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { cn } from '@/lib/util';
import { STAGE_META, ROLE_LABEL, STAGES, QUESTION_TYPE_LABEL, type Role, type Stage } from '@/lib/types';
import { inferOptionValue, keyOf, METHOD_LABEL, type QuestionMapping, type SroiConfig, type SroiIndicator } from '@/lib/sroi-config';
import { enabledFor, resolveQuestion, type EngineQuestion } from '@/lib/sroi-engine';
import type { TemplateLite, TypeLite } from './SroiSettings';
import { Chip, TREAT_TONE } from './shared';

const NEED: Partial<Record<SroiIndicator['method'], EngineQuestion['type'][]>> = {
  score: ['scale'], mean: ['scale'], rise: ['scale'], hours: ['number'], days: ['number'], cost: ['number'],
  threshold: ['single'], duration: ['single'], reference: ['single'],
};

/** 依規則、階段產生白話的運算邏輯說明 */
export function logicText(ind: SroiIndicator | undefined, stage: Stage, g: SroiConfig['global'], cap: number, qid: string): string {
  if (!ind || ind.id === 'NONE') return '保留原答，供分類統計；不計價、不替代已連結題目。';
  const side = stage === 'T0' ? '基線 B' : stage === 'T3' ? '優先作期末 E' : stage === 'T2' ? '無 T3 才作期末 E' : '';
  const meal = /meal/i.test(keyOf(qid));
  switch (ind.method) {
    case 'score': return `${side}＝原分數。E−B ≥ ${g.improveThreshold} 記 +1 人、≤ −${g.improveThreshold} 記 −1 人，其餘 0；按效益年限逐年加總後計價。`;
    case 'hours': return `${side}＝每月時數。全年淨時數＝(E−B) × ${g.volMonths}，保留負值；× 單價 × K 計價。`;
    case 'mean': return `${side}＝原分數。同一批有效配對者分別計算 B、E 平均，只看分數，不計價。`;
    case 'days': return `${side}＝${meal ? '餐／週' : '天／週'}。淨天數＝(E−B)${meal ? ` ÷ ${g.mealsPerDay}` : ''} × ${g.vegWeeks}；× ${g.co2KgPerVegDay} 公斤 CO₂e 換算減碳（情境推估）。`;
    case 'threshold': return `${side}＝選項標準值（0 未達標、1 達標）。僅 B＝0 且 E＝1 記新增 1 人；由達標轉未達標另列。`;
    case 'rise': return `${side}＝原分數。E−B ≥ ${g.improveThreshold} 記 1 人，只計數量。`;
    case 'duration': return `存選項標準值（年），與上限 ${cap} 年取較小值；僅有 T2 時取 1 年。`;
    case 'reference': return ind.id === 'AT' ? '他人歸因＝1 − 選項比例，取平均；「我沒有明顯改變」排除。只供參考，不改寫折減率。' : '取選項比例平均；「我沒有明顯改變」排除。只供參考，不改寫折減率。';
    case 'cost': return `每位幹部當天服務時數 × ${g.cadreWage} 元，加入活動投入（分母）；未填 T1 由分會補登。`;
    case 'manual': return '人工填報成果，不由問卷題目計算。';
    default: return ind.description;
  }
}

export function MappingTab({ cfg, setCfg, templates, types, errors }: {
  cfg: SroiConfig; setCfg: (c: SroiConfig) => void; templates: TemplateLite[]; types: TypeLite[]; errors: Record<string, string>;
}) {
  const [type, setType] = useState(types[0]?.key ?? '');
  const [stage, setStage] = useState<Stage>('T0');
  const [role, setRole] = useState<Role>('general');
  const ind = useMemo(() => new Map(cfg.indicators.map((i) => [i.id, i])), [cfg.indicators]);
  const ruleOptions = cfg.indicators.filter((i) => i.active && i.method !== 'manual');
  const enabled = enabledFor(cfg, type);
  const cap = cfg.types[type]?.capYears ?? 1;
  const tpl = templates.find((t) => t.event_type === type && t.stage === stage && t.role === role);

  const linkedCount = (t?: TemplateLite) => {
    if (!t) return 0;
    const en = enabledFor(cfg, t.event_type);
    return t.questions.filter((q) => resolveQuestion(cfg, t.id, q, en).rules.some((r) => r !== 'NONE')).length;
  };

  function setMap(q: EngineQuestion, m: QuestionMapping) {
    if (!tpl) return;
    setCfg({ ...cfg, mappings: { ...cfg.mappings, [tpl.id]: { ...(cfg.mappings[tpl.id] ?? {}), [q.id]: m } } });
  }
  function changeRule(q: EngineQuestion, cur: QuestionMapping, idx: number, id: string) {
    let rules = [...cur.rules];
    if (idx === 0) rules = [id, ...rules.slice(1).filter((x) => x !== id)];
    else rules = id ? [rules[0], id] : [rules[0]];
    if (rules[0] === 'NONE') rules = ['NONE'];
    let values = cur.values;
    if (q.type === 'single' && rules[0] !== 'NONE') {
      values = {};
      for (const o of q.options ?? []) { const v = cur.values?.[o] !== undefined ? cur.values[o] : inferOptionValue(rules[0], o); values[o] = v === undefined ? 0 : v; }
    } else if (rules[0] === 'NONE') values = undefined;
    setMap(q, { rules, ...(values ? { values } : {}) });
  }

  return (
    <div className="space-y-5">
      <div className="card p-5">
        <div className="grid gap-3 md:grid-cols-3">
          <div><label className="label" htmlFor="m-type">活動類型</label>
            <select id="m-type" className="input" value={type} onChange={(e) => setType(e.target.value)}>{types.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select></div>
          <div><label className="label" htmlFor="m-stage">問卷週期</label>
            <select id="m-stage" className="input" value={stage} onChange={(e) => setStage(e.target.value as Stage)}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_META[s].label}</option>)}</select></div>
          <div><label className="label" htmlFor="m-role">身分角色</label>
            <select id="m-role" className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="general">一般參加者</option><option value="cadre">佛光山幹部</option></select></div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STAGES.flatMap((s) => (['general', 'cadre'] as Role[]).map((r) => {
            const t = templates.find((x) => x.event_type === type && x.stage === s && x.role === r);
            const on = s === stage && r === role;
            return (
              <button key={`${s}${r}`} onClick={() => { setStage(s); setRole(r); }}
                className={cn('rounded-xl border-2 px-3 py-2 text-left text-[14px] transition', on ? 'border-forest bg-sprout-50' : 'border-line bg-white hover:border-sprout')}>
                <div className="font-bold">{s} {ROLE_LABEL[r]}</div>
                <div className="text-[13px] text-ink-mute">{t ? `${t.questions.length} 題・連結 ${linkedCount(t)} 題` : '無模板'}</div>
              </button>
            );
          }))}
        </div>
      </div>

      {!tpl ? <p className="card p-8 text-center text-ink-mute">這個活動類型沒有此問卷模板。</p> : (
        <div className="card p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[19px]">{tpl.name}</h2>
            <span className="font-mono text-[13px] text-ink-mute">{tpl.id}</span>
          </div>
          <p className="mb-4 flex items-start gap-2 rounded-xl bg-canvas px-4 py-3 text-[14px] text-ink-soft"><Info className="mt-0.5 h-4 w-4 shrink-0" />
            每一題對應一個成果指標（環境題在蔬食評鑑可另計 G1）。單選題請設定各選項的標準值；勾選「排除」的選項不納入計算（例如「我沒有明顯改變」）。題目代碼相同的 T0 與 T2／T3 題目會配對成 B 與 E。</p>
          <div className="space-y-3">
            {tpl.questions.map((q, n) => {
              const r = resolveQuestion(cfg, tpl.id, q, enabled);
              const cur: QuestionMapping = { rules: r.rules, values: r.values };
              const main = ind.get(r.rules[0]);
              const need = main ? NEED[main.method] : undefined;
              const mismatch = need && !need.includes(q.type);
              const t1Warn = stage === 'T1' && main && !['cost', 'store'].includes(main.method);
              const notEnabled = r.rules.filter((x) => x !== 'NONE' && !enabled.includes(x));
              const err = errors[`map.${tpl.id}.${q.id}`];
              return (
                <div key={q.id} className={cn('rounded-2xl border p-4', r.rules[0] === 'NONE' ? 'border-line bg-white' : 'border-sprout/40 bg-sprout-50/30')}>
                  <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-mute">
                        <span className="font-bold text-ink">Q{n + 1}</span><span className="font-mono">{q.id}</span><Chip>{QUESTION_TYPE_LABEL[q.type]}</Chip>
                        {q.type === 'number' && <span>{q.min ?? 0}～{q.max ?? '∞'}</span>}
                        {r.inferred && <Chip tone="bg-white text-ink-mute border-dashed border-line">依題目代碼自動對應</Chip>}
                      </div>
                      <div className="mt-1 text-[16px] font-bold">{q.label}</div>
                      <p className="mt-2 text-[14px] text-ink-soft">{logicText(main, stage, cfg.global, cap, q.id)}</p>
                      {mismatch && <p className="mt-1 flex items-center gap-1 text-[13px] font-bold text-red-700"><AlertTriangle className="h-4 w-4" />{METHOD_LABEL[main!.method]}需要{need!.map((x) => QUESTION_TYPE_LABEL[x]).join('／')}題，這題無法計算</p>}
                      {t1Warn && <p className="mt-1 flex items-center gap-1 text-[13px] font-bold text-[#7a5d0f]"><AlertTriangle className="h-4 w-4" />T1 不參與成果配對（只計投入）</p>}
                      {notEnabled.length > 0 && <p className="mt-1 text-[13px] text-[#7a5d0f]">此活動類型未勾選 {notEnabled.join('、')}，目前不計算（可到「活動類型」勾選）。</p>}
                      {err && <p className="mt-1 text-[13px] font-bold text-red-700">{err}</p>}
                    </div>
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <select aria-label={`${q.id} 成果指標`} className="input min-h-[42px] flex-1" value={r.rules[0]} onChange={(e) => changeRule(q, cur, 0, e.target.value)}>
                          {ruleOptions.map((i) => <option key={i.id} value={i.id}>{i.id}｜{i.name}</option>)}
                        </select>
                        {r.rules[0] !== 'NONE' && (
                          <select aria-label={`${q.id} 另計指標`} className="input min-h-[42px] w-[170px]" value={r.rules[1] ?? ''} onChange={(e) => changeRule(q, cur, 1, e.target.value)}>
                            <option value="">（不另計）</option>
                            {ruleOptions.filter((i) => i.id !== r.rules[0] && i.id !== 'NONE' && i.treatment !== 'value').map((i) => <option key={i.id} value={i.id}>另計 {i.id}｜{i.name}</option>)}
                          </select>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">{r.rules.filter((x) => x !== 'NONE').map((x) => { const i = ind.get(x); return i ? <Chip key={x} tone={TREAT_TONE[i.treatment]}>{x} {i.name}</Chip> : null; })}</div>
                      {q.type === 'single' && r.rules[0] !== 'NONE' && (
                        <table className="w-full text-[14px]">
                          <thead><tr className="text-left text-[12px] text-ink-mute"><th className="py-1 font-bold">選項</th><th className="w-[110px] py-1 font-bold">標準值</th><th className="w-[60px] py-1 font-bold">排除</th></tr></thead>
                          <tbody>
                            {(q.options ?? []).map((o) => {
                              const v = r.values?.[o];
                              const excluded = v === null;
                              return (
                                <tr key={o} className="border-t border-line/70">
                                  <td className="py-1 pr-2">{o}</td>
                                  <td className="py-1"><input type="number" step="any" aria-label={`${o} 標準值`} className="input min-h-[36px] py-1" disabled={excluded}
                                    value={v === null || v === undefined ? '' : v} onChange={(e) => setMap(q, { rules: r.rules, values: { ...(r.values ?? {}), [o]: e.target.value === '' ? 0 : Number(e.target.value) } })} /></td>
                                  <td className="py-1 text-center"><input type="checkbox" aria-label={`${o} 排除`} checked={excluded}
                                    onChange={(e) => setMap(q, { rules: r.rules, values: { ...(r.values ?? {}), [o]: e.target.checked ? null : (inferOptionValue(r.rules[0], o) || 0) } })} /></td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
