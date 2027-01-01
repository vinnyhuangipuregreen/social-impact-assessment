/**
 * SROI 運算引擎（純函式，前後端共用）
 *
 * 依《問卷參數設定_SROI選項運算邏輯》04_系統運算：
 *  01 讀取規則：模板編號＋題目代碼＋選項 → 規則 ID 與標準值
 *  04 配對：同一活動、同一人；須有 T0 及 T2 或 T3，期末 E 先取 T3、其次 T2
 *  05 讀取同題：B 讀 T0、E 讀期末；任一端缺答只排除該人的對應指標（有 T3 不取 T2 補洞）
 *  06 個人變化：量表 E−B ≥ 門檻 +1、≤ −門檻 −1；義工時數 (E−B) × 月數
 *  07 年限：僅 T2 時 Y＝1；有 T3 時 Y＝min(年限, 上限)
 *  08 Q(p,t)＝Σ Δ(i,p)，僅納入 Y(i) ≥ t
 *  09～10 四項折減率任一留白顯示「待補」並排除；K＝(1−DW)(1−AT)(1−DS)；V(p,t)＝Q × 單價 × K × (1−衰減)^(t−1)
 *  11～13 投入 I＝活動支出＋Σ 幹部服務時數 × 時薪；第 1 年 SROI＝V₁ ÷ I；預測型 SROI＝Σ Vt ÷ (1＋r)^t ÷ I
 */
import type { Answers, QuestionType, Role, Stage } from './types';
import {
  inferOptionValue, inferRules, keyOf, SYSTEM_INDICATORS,
  type QuestionMapping, type SroiConfig, type SroiIndicator,
} from './sroi-config';

export interface EngineQuestion { id: string; label?: string; type: QuestionType; options?: string[]; min?: number; max?: number }
export interface EngineResponse { pid: string; name?: string; stage: Stage; role: Role; answers: Answers }
export interface EngineEvent {
  id: string;
  typeKey: string;
  budget: number;
  /** 實際參加人數（分會填報）；null＝未填 */
  actualCount: number | null;
  /** 分會補登的幹部服務時數（未填 T1 的幹部） */
  extraCadreHours: number;
  /** 人工填報成果（指標 ID → 數量） */
  manual: Record<string, number | null>;
  /** 分會取消的成果指標 */
  disabled?: string[];
  questions: (stage: Stage, role: Role) => EngineQuestion[];
  setId: (stage: Stage, role: Role) => string;
  responses: EngineResponse[];
}

export interface ResolvedQuestion { q: EngineQuestion; rules: string[]; values?: Record<string, number | null>; inferred: boolean }

export interface YearRow { t: number; q: number; value: number; pv: number }
export interface IndicatorResult {
  id: string; name: string; treatment: SroiIndicator['treatment']; method: SroiIndicator['method']; unit: string;
  /** ok 已計算；pending 參數待補；nodata 無有效樣本；unlinked 問卷無對應題目 */
  status: 'ok' | 'pending' | 'nodata' | 'unlinked';
  note?: string;
  n: number;
  up?: number; down?: number; zero?: number;
  /** 有變化但效益年限待補、暫緩計價的人數 */
  pendingYears?: number;
  /** A4：年淨時數（第 1 年） */
  netQty?: number;
  avgDelta?: number;
  price?: number | null; k?: number;
  years?: YearRow[];
  v1?: number; pv?: number;
  mean?: { b: number; e: number };
  env?: { days: number; kg: number };
  gained?: number; lost?: number;
  ref?: { answered: number; valid: number; avg: number | null };
  manual?: number | null;
}

export interface PersonItem { id: string; b: number | null; e: number | null; delta: number | null; years?: number; note?: string }
export interface PersonResult {
  pid: string; name?: string; role: Role; endStage: Stage | null; years: number | null; yearsNote?: string;
  excluded?: string; items: PersonItem[];
}

export interface EventSroiResult {
  eventId: string; typeKey: string; capYears: number; forecast: boolean;
  enabled: string[];
  N: number; nSource: 'actual' | 't0';
  M: number; t0: number;
  thresholds: { web: number; report: number; webOk: boolean; reportOk: boolean };
  investment: { budget: number; cadreHours: number; extraHours: number; wage: number; cadreCost: number; total: number; ok: boolean };
  indicators: IndicatorResult[];
  yearTotals: YearRow[];
  v1: number; pv: number;
  sroi1: number | null; sroiForecast: number | null;
  net1: number; netForecast: number;
  provisional: boolean;
  persons: PersonResult[];
  anomalies: string[];
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** 某題在設定中的對應；沒有明確設定時依題目代碼與選項推斷 */
export function resolveQuestion(cfg: SroiConfig, setId: string, q: EngineQuestion, enabled: string[]): ResolvedQuestion {
  const m: QuestionMapping | undefined = cfg.mappings[setId]?.[q.id];
  if (m) return { q, rules: m.rules.length ? m.rules : ['NONE'], values: m.values, inferred: false };
  const rules = inferRules(keyOf(q.id), enabled);
  let values: Record<string, number | null> | undefined;
  if ((q.type === 'single' || q.type === 'multi') && rules[0] !== 'NONE') {
    values = {};
    for (const o of q.options ?? []) { const v = inferOptionValue(rules[0], o); if (v !== undefined) values[o] = v; }
  }
  return { q, rules, values, inferred: true };
}

/** 答案正規化：量表 1～5、數值依上下限、單選取標準值。undefined＝缺答；null＝有作答但排除（例如「我沒有明顯改變」） */
export function normalize(rq: ResolvedQuestion, raw: Answers[string] | undefined, anomalies?: string[], who?: string): number | null | undefined {
  if (raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0)) return undefined;
  const { q } = rq;
  if (q.type === 'scale') {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 5) { anomalies?.push(`${who ?? ''} ${q.id} 量表值「${raw}」超出 1～5，已排除`); return undefined; }
    return n;
  }
  if (q.type === 'number') {
    const n = Number(raw);
    if (!Number.isFinite(n) || (q.min !== undefined && n < q.min) || (q.max !== undefined && n > q.max)) {
      anomalies?.push(`${who ?? ''} ${q.id} 數值「${raw}」超出範圍，已排除`); return undefined;
    }
    return n;
  }
  if (q.type === 'single') {
    const s = String(raw);
    if (rq.values && s in rq.values) return rq.values[s];
    const v = inferOptionValue(rq.rules[0], s);
    if (v !== undefined) return v;
    anomalies?.push(`${who ?? ''} ${q.id} 選項「${s}」沒有設定標準值，已排除`);
    return undefined;
  }
  return undefined;
}

export function kFactor(ind: SroiIndicator): number | null {
  const r = [ind.deadweight, ind.attribution, ind.displacement];
  if (r.some((x) => x === null || x === undefined)) return null;
  return (1 - ind.deadweight! / 100) * (1 - ind.attribution! / 100) * (1 - ind.displacement! / 100);
}

/** 參數完整度：計價指標須有單價與四項折減率 */
export function indicatorPending(ind: SroiIndicator): string | null {
  if (ind.treatment !== 'value') return null;
  const miss: string[] = [];
  if (!(Number(ind.price) > 0)) miss.push('單價');
  if (ind.deadweight === null) miss.push('無謂損失');
  if (ind.attribution === null) miss.push('歸因於他人');
  if (ind.displacement === null) miss.push('替代效果');
  if (ind.dropoff === null) miss.push('年衰減');
  return miss.length ? `${miss.join('、')}待補` : null;
}

export const webThreshold = (N: number, g: SroiConfig['global']) => Math.max(g.webMin, Math.min(g.webMax, Math.ceil((g.webRatio / 100) * N - 1e-9)));
export const reportThreshold = (N: number, g: SroiConfig['global']) => Math.max(g.reportMin, Math.min(g.reportMax, Math.ceil((g.reportRatio / 100) * N - 1e-9)));

export function enabledFor(cfg: SroiConfig, typeKey: string, disabled: string[] = []): string[] {
  const t = cfg.types[typeKey];
  const base = t ? t.indicators : ['A1', 'A2', 'A3', 'A4', 'A5', 'CIVIC'];
  const act = new Set(cfg.indicators.filter((i) => i.active).map((i) => i.id));
  return [...base.filter((id) => act.has(id) && !disabled.includes(id)), ...SYSTEM_INDICATORS];
}

export function computeEventSroi(ev: EngineEvent, cfg: SroiConfig): EventSroiResult {
  const g = cfg.global;
  const enabled = enabledFor(cfg, ev.typeKey, ev.disabled);
  const capYears = Math.max(1, Math.round(cfg.types[ev.typeKey]?.capYears ?? 1));
  const forecast = capYears > 1;
  const anomalies: string[] = [];
  const indById = new Map(cfg.indicators.map((i) => [i.id, i]));

  // 各階段、身分的題目對應（快取）
  const cache = new Map<string, ResolvedQuestion[]>();
  const resolved = (stage: Stage, role: Role) => {
    const k = `${stage}-${role}`;
    if (!cache.has(k)) cache.set(k, ev.questions(stage, role).map((q) => resolveQuestion(cfg, ev.setId(stage, role), q, enabled)));
    return cache.get(k)!;
  };
  const findQ = (stage: Stage, role: Role, rule: string, prefer?: string) => {
    const list = resolved(stage, role).filter((r) => r.rules.includes(rule));
    return (prefer && list.find((r) => keyOf(r.q.id) === prefer)) || list[0];
  };

  // 依人彙整作答
  const people = new Map<string, { name?: string; byStage: Partial<Record<Stage, EngineResponse>> }>();
  for (const r of ev.responses) {
    const p = people.get(r.pid) ?? { name: r.name, byStage: {} };
    p.byStage[r.stage] = r;
    people.set(r.pid, p);
  }
  const t0 = [...people.values()].filter((p) => p.byStage.T0).length;

  // 投入：Σ 幹部 T1 服務時數
  let cadreHours = 0;
  for (const p of people.values()) {
    const r = p.byStage.T1;
    if (!r || r.role !== 'cadre') continue;
    const rq = findQ('T1', 'cadre', 'INPUT');
    if (!rq) continue;
    const v = normalize(rq, r.answers[rq.q.id], anomalies, p.name);
    if (typeof v === 'number') cadreHours += v;
  }
  const extraHours = Math.max(0, Number(ev.extraCadreHours) || 0);
  const cadreCost = (cadreHours + extraHours) * g.cadreWage;
  const total = Math.max(0, Number(ev.budget) || 0) + cadreCost;

  // 配對與個人變化
  type Pair = { pid: string; name?: string; b: EngineResponse; e: EngineResponse; endStage: Stage; years: number | null; yearsNote?: string };
  const pairs: Pair[] = [];
  const persons: PersonResult[] = [];
  for (const [pid, p] of people) {
    const b = p.byStage.T0;
    const e = p.byStage.T3 ?? p.byStage.T2;
    const role = (e ?? b ?? p.byStage.T1)?.role ?? 'general';
    if (!b) { persons.push({ pid, name: p.name, role, endStage: null, years: null, excluded: '缺 T0 基線問卷', items: [] }); continue; }
    if (!e) { persons.push({ pid, name: p.name, role, endStage: null, years: null, excluded: '尚無 T2／T3 追蹤問卷，不形成成果配對', items: [] }); continue; }
    const endStage = e.stage;
    let years: number | null = 1, yearsNote: string | undefined = '僅有 T2，年限取 1 年';
    if (endStage === 'T3') {
      const rq = findQ('T3', e.role, 'YEAR');
      const v = rq ? normalize(rq, e.answers[rq.q.id], anomalies, p.name) : undefined;
      if (typeof v === 'number') { years = Math.min(Math.max(0, v), capYears); yearsNote = `T3 填答 ${v} 年，上限 ${capYears} 年`; }
      else if (g.missingDuration === 'one') { years = 1; yearsNote = 'T3 效益年限缺答，視為 1 年'; }
      else { years = null; yearsNote = 'T3 效益年限缺答，暫緩逐年計價（待補）'; }
    }
    pairs.push({ pid, name: p.name, b, e, endStage, years, yearsNote });
    persons.push({ pid, name: p.name, role, endStage, years, yearsNote, items: [] });
  }
  const personOf = new Map(persons.map((p) => [p.pid, p]));

  const readPair = (pair: Pair, rule: string) => {
    const qb = findQ('T0', pair.b.role, rule);
    const qe = findQ(pair.endStage, pair.e.role, rule, qb ? keyOf(qb.q.id) : undefined);
    if (!qb || !qe) return { linked: false as const };
    const b = normalize(qb, pair.b.answers[qb.q.id], anomalies, pair.name);
    const e = normalize(qe, pair.e.answers[qe.q.id], anomalies, pair.name);
    return { linked: true as const, b, e, qb, qe };
  };

  const indicators: IndicatorResult[] = [];
  const yearTotals: YearRow[] = Array.from({ length: capYears }, (_, i) => ({ t: i + 1, q: 0, value: 0, pv: 0 }));
  let provisional = false;

  for (const id of enabled) {
    const ind = indById.get(id);
    if (!ind || id === 'NONE') continue;
    const base: IndicatorResult = { id, name: ind.name, treatment: ind.treatment, method: ind.method, unit: ind.unit, status: 'ok', n: 0 };
    if (ind.treatment === 'value') {
      base.price = ind.price;
      const k0 = kFactor(ind);
      if (k0 !== null) base.k = k0;
      if (ind.rateStatus !== 'final') provisional = true;
    }

    if (ind.method === 'manual') {
      const v = ev.manual[id];
      indicators.push({ ...base, manual: v ?? null, status: v === null || v === undefined ? 'nodata' : 'ok', note: v === null || v === undefined ? '分會尚未填報' : undefined });
      continue;
    }
    if (ind.method === 'duration') {
      const ys = pairs.filter((p) => p.years !== null).map((p) => p.years!);
      indicators.push({ ...base, n: ys.length, status: pairs.length ? 'ok' : 'nodata',
        mean: ys.length ? { b: 0, e: round(ys.reduce((a, x) => a + x, 0) / ys.length) } : undefined,
        note: `上限 ${capYears} 年；${pairs.filter((p) => p.years === null).length} 人年限待補` });
      continue;
    }
    if (ind.method === 'reference') {
      let answered = 0, valid = 0, sum = 0;
      for (const p of people.values()) {
        const r = p.byStage.T3;
        if (!r) continue;
        const rq = findQ('T3', r.role, id);
        if (!rq) continue;
        const v = normalize(rq, r.answers[rq.q.id], anomalies, p.name);
        if (v === undefined) continue;
        answered++;
        if (v === null) continue;
        valid++; sum += id === 'AT' ? 1 - v : v;
      }
      indicators.push({ ...base, n: answered, ref: { answered, valid, avg: valid ? sum / valid : null }, status: valid ? 'ok' : 'nodata' });
      continue;
    }
    if (ind.method === 'cost') {
      indicators.push({ ...base, n: cadreHours, netQty: cadreHours + extraHours, status: 'ok', note: `T1 填答 ${cadreHours} 小時＋補登 ${extraHours} 小時` });
      continue;
    }

    // 以下需要 B／E 配對
    let linkedAny = false, n = 0, up = 0, down = 0, zero = 0, sumDelta = 0, sumB = 0, sumE = 0, gained = 0, lost = 0, days = 0;
    const deltas: { d: number; years: number | null }[] = [];
    for (const pair of pairs) {
      const r = readPair(pair, id);
      if (!r.linked) continue;
      linkedAny = true;
      const person = personOf.get(pair.pid)!;
      if (typeof r.b !== 'number' || typeof r.e !== 'number') {
        person.items.push({ id, b: r.b ?? null, e: r.e ?? null, delta: null, note: '任一端缺答，排除此指標' });
        continue;
      }
      n++;
      const raw = r.e - r.b;
      sumB += r.b; sumE += r.e; sumDelta += raw;
      if (ind.method === 'score') {
        const d = raw >= g.improveThreshold ? 1 : raw <= -g.improveThreshold ? -1 : 0;
        if (d > 0) up++; else if (d < 0) down++; else zero++;
        let y = pair.years;
        if (d < 0 && y !== null && y < g.negativeMinYears) y = Math.min(capYears, g.negativeMinYears);
        deltas.push({ d, years: y });
        person.items.push({ id, b: r.b, e: r.e, delta: d, years: y ?? undefined, note: y === null ? '年限待補' : undefined });
      } else if (ind.method === 'hours') {
        const d = raw * g.volMonths;
        if (d > 0) up++; else if (d < 0) down++; else zero++;
        let y = pair.years;
        if (d < 0 && y !== null && y < g.negativeMinYears) y = Math.min(capYears, g.negativeMinYears);
        deltas.push({ d, years: y });
        person.items.push({ id, b: r.b, e: r.e, delta: round(d), years: y ?? undefined, note: y === null ? '年限待補' : undefined });
      } else if (ind.method === 'mean') {
        person.items.push({ id, b: r.b, e: r.e, delta: raw });
      } else if (ind.method === 'days') {
        const div = /meal/i.test(keyOf(r.qb.q.id)) ? g.mealsPerDay : 1;
        const d = (raw / div) * g.vegWeeks;
        days += d;
        person.items.push({ id, b: r.b, e: r.e, delta: round(d), note: div > 1 ? `餐數 ÷ ${div} × ${g.vegWeeks} 週` : `× ${g.vegWeeks} 週` });
      } else if (ind.method === 'threshold') {
        const d = r.b === 0 && r.e === 1 ? 1 : 0;
        if (d) gained++;
        if (r.b === 1 && r.e === 0) lost++;
        person.items.push({ id, b: r.b, e: r.e, delta: d, note: r.b === 1 && r.e === 0 ? '由達標轉為未達標' : undefined });
      } else if (ind.method === 'rise') {
        const d = raw >= g.improveThreshold ? 1 : 0;
        if (d) gained++;
        person.items.push({ id, b: r.b, e: r.e, delta: d });
      }
    }
    if (!linkedAny) { indicators.push({ ...base, status: pairs.length ? 'unlinked' : 'nodata', note: pairs.length ? '問卷沒有對應題目' : '尚無有效配對' }); continue; }
    const res: IndicatorResult = { ...base, n, status: n ? 'ok' : 'nodata', avgDelta: n ? round(sumDelta / n) : undefined };
    if (ind.method === 'mean') res.mean = n ? { b: round(sumB / n), e: round(sumE / n) } : undefined;
    if (ind.method === 'days') res.env = { days: round(days), kg: round(days * g.co2KgPerVegDay) };
    if (ind.method === 'threshold') { res.gained = gained; res.lost = lost; }
    if (ind.method === 'rise') res.gained = gained;
    if (ind.method === 'score' || ind.method === 'hours') {
      res.up = up; res.down = down; res.zero = zero;
      res.pendingYears = deltas.filter((x) => x.years === null && x.d !== 0).length;
      if (ind.treatment === 'value') {
        const pend = indicatorPending(ind);
        const k = kFactor(ind);
        const years: YearRow[] = [];
        for (let t = 1; t <= capYears; t++) {
          const q = deltas.filter((x) => x.years !== null && x.years >= t).reduce((a, x) => a + x.d, 0);
          const value = pend || k === null ? 0 : q * Number(ind.price) * k * Math.pow(1 - (ind.dropoff ?? 0) / 100, t - 1);
          const pv = value / Math.pow(1 + g.discountRate / 100, t);
          years.push({ t, q: round(q, 4), value, pv });
        }
        res.years = years;
        res.netQty = years[0]?.q ?? 0;
        if (pend || k === null) { res.status = 'pending'; res.note = pend ?? '折減率待補'; }
        else {
          res.k = k;
          res.v1 = years[0]?.value ?? 0;
          res.pv = years.reduce((a, y) => a + y.pv, 0);
          years.forEach((y, i) => { yearTotals[i].q += y.q; yearTotals[i].value += y.value; yearTotals[i].pv += y.pv; });
          if (!n) res.status = 'nodata';
        }
      }
    }
    indicators.push(res);
  }

  const v1 = yearTotals[0]?.value ?? 0;
  const pv = yearTotals.reduce((a, y) => a + y.pv, 0);
  const N = ev.actualCount && ev.actualCount > 0 ? ev.actualCount : t0;
  const M = pairs.length;
  const web = webThreshold(N, g), report = reportThreshold(N, g);
  return {
    eventId: ev.id, typeKey: ev.typeKey, capYears, forecast, enabled,
    N, nSource: ev.actualCount && ev.actualCount > 0 ? 'actual' : 't0', M, t0,
    thresholds: { web, report, webOk: M >= web, reportOk: M >= report },
    investment: { budget: Math.max(0, Number(ev.budget) || 0), cadreHours, extraHours, wage: g.cadreWage, cadreCost, total, ok: total > 0 },
    indicators, yearTotals, v1, pv,
    sroi1: total > 0 ? v1 / total : null,
    sroiForecast: forecast && total > 0 ? pv / total : null,
    net1: v1 - total, netForecast: pv - total,
    provisional, persons, anomalies: [...new Set(anomalies)].slice(0, 50),
  };
}
