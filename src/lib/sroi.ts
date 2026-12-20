import type { SroiParams, Stage } from './types';

/**
 * SROI 計算引擎（純函式，前後端共用，可於參數頁即時預覽）
 *
 * 每位參加者 i、每個向度 d：
 *   Δ = 最近一次追蹤分數（T3 > T2 > T1） − T0 基線分數
 *   若 Δ ≥ 提升門檻 → 計為「有成效」
 * 向度價值 = 有成效人數 × 財務代理金額 × 權重
 * 淨價值   = 向度價值 × (1 − 無謂損失) × (1 − 替代效果) × (1 − 歸因)
 * 期間價值 = Σ_{y=0}^{年限−1} 淨價值 × (1 − 衰減率)^y
 * SROI    = 總期間價值 ÷ 總投入
 */
export interface SroiPair { d0: Record<string, number>; dl: Record<string, number>; latest: Stage }
export interface SroiEventInput { id: string; name: string; type: string; budget: number; t0Count: number; pairs: SroiPair[] }

export interface SroiDimResult { key: string; label: string; improved: number; measured: number; avgDelta: number; gross: number; net: number }
export interface SroiEventResult { id: string; name: string; type: string; investment: number; value: number; ratio: number; confirmed: boolean; pairs: number }
export interface SroiResult {
  ratio: number; totalValue: number; totalInvestment: number; grossValue: number;
  dims: SroiDimResult[]; events: SroiEventResult[]; confirmedShare: number; pairs: number;
}

export function computeSroi(inputs: SroiEventInput[], p: SroiParams): SroiResult {
  const factor = (1 - p.deadweight / 100) * (1 - p.displacement / 100) * (1 - p.attribution / 100);
  let duration = 0;
  for (let y = 0; y < Math.max(1, Math.round(p.durationYears)); y++) duration += Math.pow(1 - p.dropoff / 100, y);

  const dimAgg = new Map<string, SroiDimResult & { sumDelta: number }>();
  for (const d of p.dimensions) dimAgg.set(d.key, { key: d.key, label: d.label, improved: 0, measured: 0, avgDelta: 0, gross: 0, net: 0, sumDelta: 0 });

  const events: SroiEventResult[] = [];
  let totalValue = 0, totalInv = 0, gross = 0, confirmedPairs = 0, allPairs = 0;

  for (const ev of inputs) {
    let evValue = 0;
    let confirmed = 0;
    for (const pair of ev.pairs) {
      if (pair.latest !== 'T1') confirmed++;
      for (const d of p.dimensions) {
        const a = pair.d0[d.key], b = pair.dl[d.key];
        if (a === undefined || b === undefined) continue;
        const agg = dimAgg.get(d.key)!;
        const delta = b - a;
        agg.measured++;
        agg.sumDelta += delta;
        if (delta >= p.improveThreshold) {
          agg.improved++;
          const g = d.proxy * d.weight;
          agg.gross += g;
          agg.net += g * factor * duration;
          evValue += g * factor * duration;
          gross += g;
        }
      }
    }
    const investment = ev.budget > 0 ? ev.budget : ev.t0Count * p.defaultCostPerPerson;
    totalValue += evValue;
    totalInv += investment;
    confirmedPairs += confirmed;
    allPairs += ev.pairs.length;
    events.push({
      id: ev.id, name: ev.name, type: ev.type, investment, value: evValue,
      ratio: investment > 0 ? evValue / investment : 0,
      confirmed: ev.pairs.length > 0 && confirmed / ev.pairs.length >= 0.5, pairs: ev.pairs.length,
    });
  }

  const dims = [...dimAgg.values()].map(({ sumDelta, ...d }) => ({ ...d, avgDelta: d.measured ? sumDelta / d.measured : 0 }));
  return {
    ratio: totalInv > 0 ? totalValue / totalInv : 0, totalValue, totalInvestment: totalInv, grossValue: gross,
    dims, events, confirmedShare: allPairs ? confirmedPairs / allPairs : 0, pairs: allPairs,
  };
}
