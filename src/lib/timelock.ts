import type { EventPhase, Stage } from './types';
import { activeLifecycle, phaseOf, type Lifecycle } from './lifecycle';
import { addDays, diffDays } from './util';

/** 各階段開放窗口（相對活動日的天數，含頭含尾）：依後台「問卷週期設定」 */
function windowOf(s: Stage, c: Lifecycle = activeLifecycle()) {
  const st = c.stages[s];
  return { from: st.open, to: st.close };
}
export const STAGE_WINDOW: Record<Stage, { from: number | null; to: number }> = {
  get T0() { return windowOf('T0'); },
  get T1() { return windowOf('T1'); },
  get T2() { return windowOf('T2'); },
  get T3() { return windowOf('T3'); },
};

export type LockState = 'open' | 'locked' | 'closed';
export interface StageStatus {
  stage: Stage; state: LockState; opensOn: string | null; closesOn: string; daysUntilOpen: number; daysUntilClose: number;
}

export function stageStatus(eventDate: string, stage: Stage, today: string, mode: 'strict' | 'demo' = 'strict', c?: Lifecycle): StageStatus {
  const w = windowOf(stage, c);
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

export function eventPhase(eventDate: string, today: string, c?: Lifecycle): EventPhase {
  return phaseOf(diffDays(today, eventDate), c);
}
