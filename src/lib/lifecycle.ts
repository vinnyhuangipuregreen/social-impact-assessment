import type { EventPhase, Stage } from './types';

/**
 * 四階段生命週期設定（後台「問卷週期設定」可調整，前後台共用）
 * 天數皆為「相對活動日」：0 = 活動當天、90 = 活動後第 90 天、負數 = 活動前
 */
export interface StageCycle {
  name: string;        // 階段名稱，例如「三個月追蹤」
  short: string;       // 簡稱，例如「3 個月」
  open: number | null; // 開放日（T0 為 null：活動建立後立即開放）
  close: number;       // 截止日（含當天）
  notify: boolean;     // 開放當天是否推播提醒（T0 不推播）
}
export interface Lifecycle {
  stages: Record<Stage, StageCycle>;
  remindHour: number;  // 推播時間（台北時間，整點）
  locked: boolean;     // 鎖定預設值：true = 儲存時檢核系統週期規則；false = 自訂，不檢核
}

// 畫面顯示代號（與 types.ts 的 STAGE_CODE 相同；此檔不能引用 types.ts 以免循環相依）
const CODE = { T0: 'T-1', T1: 'T0', T2: 'T1', T3: 'T2' } as const;

export const DEFAULT_LIFECYCLE: Lifecycle = {
  stages: {
    T0: { name: '基線問卷', short: '基線', open: null, close: 0, notify: false },
    T1: { name: '活動當下問卷', short: '活動當下', open: 0, close: 7, notify: true },
    T2: { name: '三個月追蹤', short: '3 個月', open: 90, close: 120, notify: true },
    T3: { name: '六個月追蹤', short: '6 個月', open: 180, close: 210, notify: true },
  },
  remindHour: 9,
  locked: true,
};

const STAGE_KEYS: Stage[] = ['T0', 'T1', 'T2', 'T3'];

/** 補齊缺漏欄位，避免舊資料或手動修改造成錯誤 */
export function normalizeLifecycle(raw: unknown): Lifecycle {
  const r = (raw ?? {}) as Partial<Lifecycle>;
  const stages = {} as Record<Stage, StageCycle>;
  for (const s of STAGE_KEYS) {
    const d = DEFAULT_LIFECYCLE.stages[s];
    const v = (r.stages?.[s] ?? {}) as Partial<StageCycle>;
    stages[s] = {
      name: (v.name ?? d.name).toString().trim() || d.name,
      short: (v.short ?? d.short).toString().trim() || d.short,
      open: s === 'T0' ? null : Number.isFinite(Number(v.open)) ? Math.round(Number(v.open)) : d.open,
      close: Number.isFinite(Number(v.close)) ? Math.round(Number(v.close)) : d.close,
      notify: s === 'T0' ? false : typeof v.notify === 'boolean' ? v.notify : d.notify,
    };
  }
  const h = Number(r.remindHour);
  return {
    stages,
    remindHour: Number.isInteger(h) && h >= 0 && h <= 23 ? h : DEFAULT_LIFECYCLE.remindHour,
    locked: typeof r.locked === 'boolean' ? r.locked : true,
  };
}

/** 不檢核模式下仍提醒（不擋儲存）：可能讓問卷永遠不開放或階段重疊的設定 */
export function lifecycleWarnings(c: Lifecycle): string[] {
  const w: string[] = [];
  const { T1, T2, T3 } = c.stages;
  for (const s of STAGE_KEYS) {
    const st = c.stages[s];
    if (st.open !== null && st.close < st.open) w.push(`${CODE[s]} 截止日早於開放日，這個問卷將不會開放`);
  }
  if ((T2.open ?? 0) <= T1.close) w.push('T1 與 T0 的開放期間重疊');
  if ((T3.open ?? 0) <= T2.close) w.push('T2 與 T1 的開放期間重疊');
  return w;
}

export function lifecycleSummary(c: Lifecycle): string {
  return STAGE_KEYS.map((s) => `${CODE[s]} ${c.stages[s].open === null ? '建立' : c.stages[s].open}～${c.stages[s].close}`).join('、');
}

/** 檢查設定是否符合系統週期規則；回傳 { 欄位: 錯誤訊息 } */
export function validateLifecycle(c: Lifecycle): Record<string, string> {
  const e: Record<string, string> = {};
  const { T0, T1, T2, T3 } = c.stages;
  for (const s of STAGE_KEYS) {
    const st = c.stages[s];
    if (!st.name || st.name.length > 20) e[`${s}.name`] = '名稱需 1～20 字';
    if (!st.short || st.short.length > 10) e[`${s}.short`] = '簡稱需 1～10 字';
    if (Math.abs(st.close) > 1095) e[`${s}.close`] = '天數需在 ±1095 天內';
    if (st.open !== null && Math.abs(st.open) > 1095) e[`${s}.open`] = '天數需在 ±1095 天內';
    if (st.open !== null && st.close < st.open) e[`${s}.close`] = '截止日不可早於開放日';
  }
  if (T0.close < -60 || T0.close > 30) e['T0.close'] = 'T-1 截止日需介於活動前 60 天～活動後 30 天';
  if (T1.open! < -7 || T1.open! > 30) e['T1.open'] = 'T0 開放日需介於活動前 7 天～活動後 30 天';
  if (T2.open! <= T1.close) e['T2.open'] = `T1 需在 T0 截止（第 ${T1.close} 天）之後才開放`;
  if (T3.open! <= T2.close) e['T3.open'] = `T2 需在 T1 截止（第 ${T2.close} 天）之後才開放`;
  if (c.remindHour < 0 || c.remindHour > 23) e.remindHour = '推播時間需為 0～23 點';
  return e;
}

// ───────── 目前生效的設定（伺服器每次讀取資料庫後更新；瀏覽器由 LifecycleProvider 注入） ─────────
let ACTIVE: Lifecycle = DEFAULT_LIFECYCLE;
export function setActiveLifecycle(c: Lifecycle): void { ACTIVE = c; }
export function activeLifecycle(): Lifecycle { return ACTIVE; }

export function dayText(n: number): string {
  if (n === 0) return '活動當天';
  return n > 0 ? `活動後第 ${n} 天` : `活動前 ${-n} 天`;
}

/** 依設定自動產生的階段說明，例如「活動後第 90 天解鎖，開放 31 天，推播通知」 */
export function stageDesc(s: Stage, c: Lifecycle = ACTIVE): string {
  const st = c.stages[s];
  if (s === 'T0') return `併入報名表，報名即填寫（${st.close === 0 ? '至活動當天' : `至${dayText(st.close)}`}截止）`;
  const len = st.close - (st.open ?? 0) + 1;
  const how = s === 'T1' ? '現場掃 QR Code' : st.notify ? '推播通知' : '不推播';
  return `${dayText(st.open ?? 0)}解鎖，開放 ${len} 天，${how}`;
}

export function phaseOf(diffFromEvent: number, c: Lifecycle = ACTIVE): EventPhase {
  const { T1, T3 } = c.stages;
  if (diffFromEvent < Math.min(0, T1.open ?? 0)) return 'preparing';
  if (diffFromEvent <= T1.close) return 'live';
  if (diffFromEvent < (T3.open ?? 0)) return 'followup3';
  if (diffFromEvent <= T3.close) return 'followup6';
  return 'closed';
}

export function phaseLabel(p: EventPhase, c: Lifecycle = ACTIVE): string {
  return {
    preparing: '籌備報名中', live: '活動進行中',
    followup3: `${c.stages.T2.short}追蹤中`, followup6: `${c.stages.T3.short}追蹤中`, closed: '已結案',
  }[p];
}
