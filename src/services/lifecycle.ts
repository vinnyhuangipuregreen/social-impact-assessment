import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { DEFAULT_LIFECYCLE, normalizeLifecycle, setActiveLifecycle, validateLifecycle, type Lifecycle } from '@/lib/lifecycle';
import { addDays, safeJson, taipeiMorningIso } from '@/lib/util';
import type { Stage } from '@/lib/types';

export class LifecycleError extends Error {
  constructor(public fields: Record<string, string>) { super('週期設定有誤，請檢查標示的欄位'); }
}

/** 讀取四階段週期設定，並設為本次請求的生效設定 */
export async function getLifecycle(): Promise<Lifecycle> {
  await ensureDb();
  const r = await one<{ value_json: string }>("SELECT value_json FROM sia_parameters WHERE key = 'lifecycle'");
  const c = r ? normalizeLifecycle(safeJson(r.value_json, DEFAULT_LIFECYCLE)) : DEFAULT_LIFECYCLE;
  setActiveLifecycle(c);
  return c;
}

/** 儲存設定，並把尚未發送的推播依新天數重新排程 */
export async function saveLifecycle(raw: unknown): Promise<{ lifecycle: Lifecycle; rescheduled: number; cancelled: number }> {
  await ensureDb();
  const c = normalizeLifecycle(raw);
  const errs = validateLifecycle(c);
  if (Object.keys(errs).length) throw new LifecycleError(errs);
  await run(`INSERT INTO sia_parameters (key, value_json, updated_at) VALUES ('lifecycle', ?, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`, [JSON.stringify(c)]);
  setActiveLifecycle(c);

  const pending = await all<{ id: string; stage: Stage; event_date: string }>(
    `SELECT n.id, n.stage, e.event_date FROM sia_notifications n JOIN sia_events e ON e.id = n.event_id WHERE n.status = 'pending'`);
  let rescheduled = 0, cancelled = 0;
  for (const n of pending) {
    const st = c.stages[n.stage];
    if (!st) continue;
    if (!st.notify) {
      await run(`UPDATE sia_notifications SET status = 'skipped', error = '此階段已關閉推播' WHERE id = ?`, [n.id]);
      cancelled++;
      continue;
    }
    await run('UPDATE sia_notifications SET scheduled_at = ? WHERE id = ?', [taipeiMorningIso(addDays(n.event_date, st.open ?? 0), c.remindHour), n.id]);
    rescheduled++;
  }
  // 重新開啟推播的階段：把先前因關閉而略過的恢復待發送
  for (const s of ['T1', 'T2', 'T3'] as Stage[]) {
    if (!c.stages[s].notify) continue;
    const rows = await all<{ id: string; event_date: string }>(
      `SELECT n.id, e.event_date FROM sia_notifications n JOIN sia_events e ON e.id = n.event_id
       WHERE n.status = 'skipped' AND n.error = '此階段已關閉推播' AND n.stage = ?`, [s]);
    for (const n of rows) {
      await run(`UPDATE sia_notifications SET status = 'pending', error = NULL, scheduled_at = ? WHERE id = ?`,
        [taipeiMorningIso(addDays(n.event_date, c.stages[s].open ?? 0), c.remindHour), n.id]);
      rescheduled++;
    }
  }
  const sum = (['T0', 'T1', 'T2', 'T3'] as Stage[]).map((s) => `${s}:${c.stages[s].open ?? '建立'}~${c.stages[s].close}`).join(' ');
  await audit('admin', 'lifecycle.update', 'lifecycle', `${sum}；重新排程 ${rescheduled} 筆、取消 ${cancelled} 筆`);
  return { lifecycle: c, rescheduled, cancelled };
}
