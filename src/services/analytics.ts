import { all, one } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { listEvents, type EventWithStats } from './events';
import { computeEvents, getSroiConfig } from './sroi';
import type { EventSroiResult } from '@/lib/sroi-engine';
import { DIMENSIONS } from '@/lib/default-template';
import type { Stage } from '@/lib/types';
import { STAGES } from '@/lib/types';
import { safeJson } from '@/lib/util';

interface RespLite { event_id: string; participant_id: string; stage: Stage; dim_scores_json: string; submitted_at: string }

export interface SroiDimResult { key: string; label: string; improved: number; measured: number; avgDelta: number; gross: number; net: number }
export interface SroiEventResult { id: string; name: string; type: string; investment: number; value: number; ratio: number; confirmed: boolean; pairs: number }
export interface SroiResult {
  ratio: number; totalValue: number; totalInvestment: number; grossValue: number;
  dims: SroiDimResult[]; events: SroiEventResult[]; confirmedShare: number; pairs: number;
  /** 計價指標折減率仍為暫定 */
  provisional: boolean;
}

/** 彙總各活動的第 1 年 SROI（依問卷參數設定即時重算） */
export async function aggregateSroi(events: EventWithStats[]): Promise<{ sroi: SroiResult; results: Map<string, EventSroiResult> }> {
  const cfg = await getSroiConfig();
  const results = await computeEvents(events, cfg);
  const valued = cfg.indicators.filter((i) => i.active && i.treatment === 'value');
  const dims: SroiDimResult[] = valued.map((i) => ({ key: i.id, label: i.name, improved: 0, measured: 0, avgDelta: 0, gross: 0, net: 0 }));
  const sumDelta = new Map<string, number>();
  let totalValue = 0, totalInv = 0, pairs = 0, okPairs = 0, provisional = false;
  const evs: SroiEventResult[] = [];
  for (const e of events) {
    const r = results.get(e.id);
    if (!r) continue;
    totalValue += r.v1; totalInv += r.investment.total; pairs += r.M;
    if (r.thresholds.webOk) okPairs += r.M;
    if (r.provisional) provisional = true;
    for (const d of dims) {
      const x = r.indicators.find((i) => i.id === d.key);
      if (!x) continue;
      d.measured += x.n; d.improved += x.up ?? 0; d.net += x.v1 ?? 0;
      d.gross += (x.up ?? 0) * Number(cfg.indicators.find((i) => i.id === d.key)?.price ?? 0);
      sumDelta.set(d.key, (sumDelta.get(d.key) ?? 0) + (x.avgDelta ?? 0) * x.n);
    }
    evs.push({ id: e.id, name: e.name, type: e.type, investment: r.investment.total, value: r.v1, ratio: r.sroi1 ?? 0, confirmed: r.thresholds.webOk, pairs: r.M });
  }
  for (const d of dims) d.avgDelta = d.measured ? (sumDelta.get(d.key) ?? 0) / d.measured : 0;
  return {
    results,
    sroi: { ratio: totalInv > 0 ? totalValue / totalInv : 0, totalValue, totalInvestment: totalInv, grossValue: dims.reduce((a, d) => a + d.gross, 0),
      dims, events: evs, confirmedShare: pairs ? okPairs / pairs : 0, pairs, provisional },
  };
}

export interface FunnelItem { stage: Stage; count: number; eligible: number; rate: number }

export function stageRates(events: EventWithStats[]): FunnelItem[] {
  return STAGES.map((s) => {
    // 只計入「該階段已開放過」的活動，避免未開放階段拉低回收率
    const evs = events.filter((e) => e.stages[s].state !== 'locked');
    const count = evs.reduce((a, e) => a + e.counts[s], 0);
    const eligible = s === 'T0' ? evs.reduce((a, e) => a + e.expected_count, 0) : evs.reduce((a, e) => a + e.counts.T0, 0);
    return { stage: s, count, eligible, rate: eligible ? count / eligible : 0 };
  });
}

export interface Dashboard {
  kpi: { events: number; participants: number; responses: number; avgRate: number; sroi: number; totalValue: number; totalInvestment: number; activeBranches: number };
  funnel: FunnelItem[];
  byType: { type: string; events: number; participants: number; value: number; ratio: number }[];
  byRegion: { region: string; branches: number; events: number; participants: number; value: number; ratio: number }[];
  org: { regions: number; branches: number; activeRegions: number };
  monthly: { month: string; T0: number; T1: number; T2: number; T3: number }[];
  dimTrend: { dimension: string; T0: number; T1: number; T2: number; T3: number }[];
  events: (EventWithStats & { sroi: number; value: number; confirmed: boolean })[];
  sroi: SroiResult;
}

/** 儀表板範圍：all 全部專區、region 督導區團報專區（督導區聯合活動）、branch 分會籌備專區（分會活動） */
export type DashScope = 'all' | 'region' | 'branch';
export const DASH_SCOPES: { key: DashScope; label: string }[] = [
  { key: 'all', label: '全部專區' }, { key: 'region', label: '督導區團報專區' }, { key: 'branch', label: '分會籌備專區' },
];
export const asDashScope = (v?: string | string[]): DashScope => (v === 'region' || v === 'branch' ? v : 'all');

export async function getDashboard(filter: { branchId?: string; scope?: DashScope } = {}): Promise<Dashboard> {
  await ensureDb();
  const events = await listEvents({ branchId: filter.branchId, scope: filter.scope && filter.scope !== 'all' ? filter.scope : undefined });
  const { sroi } = await aggregateSroi(events);
  const ids = events.map((e) => e.id);
  const rows = ids.length
    ? await all<RespLite>(`SELECT event_id, participant_id, stage, dim_scores_json, submitted_at FROM sia_responses WHERE event_id IN (${ids.map(() => '?').join(',')})`, ids)
    : [];

  const funnel = stageRates(events);
  const rated = funnel.filter((f) => f.eligible > 0);
  const participants = new Set(rows.filter((r) => r.stage === 'T0').map((r) => r.participant_id)).size;

  // 月度趨勢（近 12 個月）
  const months: string[] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push(d.toISOString().slice(0, 7));
  }
  const monthly = months.map((m) => ({ month: m, T0: 0, T1: 0, T2: 0, T3: 0 }));
  for (const r of rows) {
    const idx = months.indexOf(String(r.submitted_at).slice(0, 7));
    if (idx >= 0) monthly[idx][r.stage]++;
  }

  // 向度平均分數變化
  const sums: Record<string, Record<Stage, { t: number; n: number }>> = {};
  for (const d of DIMENSIONS) sums[d.key] = { T0: { t: 0, n: 0 }, T1: { t: 0, n: 0 }, T2: { t: 0, n: 0 }, T3: { t: 0, n: 0 } };
  for (const r of rows) {
    const ds = safeJson<Record<string, number>>(r.dim_scores_json, {});
    for (const [k, v] of Object.entries(ds)) if (sums[k]) { sums[k][r.stage].t += v; sums[k][r.stage].n++; }
  }
  const dimTrend = DIMENSIONS.map((d) => {
    const s = sums[d.key];
    const avg = (st: Stage) => (s[st].n ? Math.round((s[st].t / s[st].n) * 100) / 100 : 0);
    return { dimension: d.label, T0: avg('T0'), T1: avg('T1'), T2: avg('T2'), T3: avg('T3') };
  });

  const typeMap = new Map<string, { type: string; events: number; participants: number; value: number; inv: number }>();
  for (const e of events) {
    const ev = sroi.events.find((x) => x.id === e.id);
    const t = typeMap.get(e.type) ?? { type: e.type, events: 0, participants: 0, value: 0, inv: 0 };
    t.events++; t.participants += e.counts.T0; t.value += ev?.value ?? 0; t.inv += ev?.investment ?? 0;
    typeMap.set(e.type, t);
  }
  const byType = [...typeMap.values()].map(({ inv, ...t }) => ({ ...t, ratio: inv ? t.value / inv : 0 })).sort((a, b) => b.value - a.value);

  const regionMap = new Map<string, { region: string; branchSet: Set<string>; events: number; participants: number; value: number; inv: number }>();
  for (const e of events) {
    const isRegionEvent = e.scope === 'region';
    const key = isRegionEvent ? '督導區聯合活動' : (e.region_name ?? '未分類');
    const ev = sroi.events.find((x) => x.id === e.id);
    const t = regionMap.get(key) ?? { region: key, branchSet: new Set<string>(), events: 0, participants: 0, value: 0, inv: 0 };
    if (!isRegionEvent) t.branchSet.add(e.branch_id);
    t.events++; t.participants += e.counts.T0; t.value += ev?.value ?? 0; t.inv += ev?.investment ?? 0;
    regionMap.set(key, t);
  }
  const byRegion = [...regionMap.values()].map(({ branchSet, inv, ...t }) => ({ ...t, branches: branchSet.size, ratio: inv ? t.value / inv : 0 }))
    .sort((a, b) => b.participants - a.participants);
  // 參與的督導區：分會活動所屬督導區＋督導區聯合活動有團報的督導區
  const branchEvents = events.filter((e) => e.scope !== 'region');
  const regionEventIds = events.filter((e) => e.scope === 'region').map((e) => e.id);
  const regionSet = new Set(branchEvents.map((e) => e.region_name ?? '未分類'));
  if (regionEventIds.length) {
    const regs = await all<{ name: string }>(`SELECT DISTINCT r.name FROM sia_group_regs g JOIN sia_regions r ON r.id = g.region_id WHERE g.event_id IN (${regionEventIds.map(() => '?').join(',')})`, regionEventIds);
    for (const r of regs) regionSet.add(r.name);
  }
  const orgCounts = await one<{ regions: number; branches: number }>(
    `SELECT (SELECT COUNT(DISTINCT region_id) FROM sia_branches WHERE active = 1) AS regions, (SELECT COUNT(*) FROM sia_branches WHERE active = 1) AS branches`);

  return {
    byRegion,
    org: { regions: Number(orgCounts?.regions ?? 0), branches: Number(orgCounts?.branches ?? 0), activeRegions: regionSet.size },
    kpi: {
      events: events.length, participants, responses: rows.length,
      avgRate: rated.length ? rated.reduce((a, f) => a + f.rate, 0) / rated.length : 0,
      sroi: sroi.ratio, totalValue: sroi.totalValue, totalInvestment: sroi.totalInvestment,
      activeBranches: new Set(branchEvents.map((e) => e.branch_id)).size,
    },
    funnel, byType, monthly, dimTrend,
    events: events.map((e) => {
      const r = sroi.events.find((x) => x.id === e.id);
      return { ...e, sroi: r?.ratio ?? 0, value: r?.value ?? 0, confirmed: r?.confirmed ?? false };
    }),
    sroi,
  };
}
