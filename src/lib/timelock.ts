import type { EventPhase, Stage } from './types';
import { addDays, diffDays } from './util';

/** 各階段開放窗口（相對活動日的天數，含頭含尾） */
export const STAGE_WINDOW: Record<Stage, { from: number | null; to: number }> = {
  T0: { from: null, to: 0 },   // 建立活動起至活動當天
  T1: { from: 0, to: 7 },      // 活動當天起 7 天
  T2: { from: 90, to: 120 },   // 活動後 90 天起 30 天
  T3: { from: 180, to: 210 },  // 活動後 180 天起 30 天
};

export type LockState = 'open' | 'locked' | 'closed';
export interface StageStatus {
  stage: Stage; state: LockState; opensOn: string | null; closesOn: string; daysUntilOpen: number; daysUntilClose: number;
}

export function stageStatus(eventDate: string, stage: Stage, today: string, mode: 'strict' | 'demo' = 'strict'): StageStatus {
  const w = STAGE_WINDOW[stage];
  const opensOn = w.from === null ? null : addDays(eventDate, w.from);
  const closesOn = addDays(eventDate, w.to);
  const daysUntilOpen = opensOn ? diffDays(opensOn, today) : 0;
  const daysUntilClose = diffDays(closesOn, today);
  let state: LockState = 'open';
  if (opensOn && daysUntilOpen > 0) state = 'locked';
  else if (daysUntilClose < 0) state = 'closed';
  if (mode === 'demo') state = 'open';
  return { stage, state, opensOn, closesOn, daysUntilOpen, daysUntilClose };
}

export function eventPhase(eventDate: string, today: string): EventPhase {
  const d = diffDays(today, eventDate);
  if (d < 0) return 'preparing';
  if (d <= 7) return 'live';
  if (d < 180) return 'followup3';
  if (d <= 210) return 'followup6';
  return 'closed';
}
