import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import {
  DEFAULT_LIFECYCLE, lifecycleSummary, normalizeLifecycle, phaseLabel, phaseOf, setActiveLifecycle, validateLifecycle, type Lifecycle,
} from '@/lib/lifecycle';
import { addDays, diffDays, safeJson, taipeiDate, taipeiMorningIso } from '@/lib/util';
import type { EventPhase, Stage } from '@/lib/types';

export class LifecycleError extends Error {
  constructor(public fields: Record<string, string>) { super('週期設定不符合系統規則，請檢查標示的欄位'); }
}

export interface LifecycleVersion {
  version: number;          // 0 = 系統預設（尚未異動）
  config: Lifecycle;
  locked: boolean;
  actor: string;
  summary: string;
  applied_count: number;
  created_at: string | null;
  in_use: number;           // 目前仍使用此版本的活動數
}

interface HistRow { version: number; config_json: string; locked: number; actor: string; summary: string; applied_count: number; created_at: string }

/** 所有版本的週期設定（版本號 → 設定），版本 0 為系統預設 */
export async function getCycleMap(): Promise<Map<number, Lifecycle>> {
  await ensureDb();
  const rows = await all<{ version: number; config_json: string }>('SELECT version, config_json FROM sia_lifecycle_history');
  const m = new Map<number, Lifecycle>([[0, DEFAULT_LIFECYCLE]]);
  for (const r of rows) m.set(Number(r.version), normalizeLifecycle(safeJson(r.config_json, DEFAULT_LIFECYCLE)));
  return m;
}

/** 目前生效（最新版）的週期設定，並設為本次請求的生效設定 */
export async function getLifecycle(): Promise<Lifecycle> {
  const cur = await currentVersion();
  setActiveLifecycle(cur.config);
  return cur.config;
}

export async function currentVersion(): Promise<{ version: number; config: Lifecycle; updatedAt: string | null; actor: string }> {
  await ensureDb();
  const r = await one<HistRow>('SELECT * FROM sia_lifecycle_history ORDER BY version DESC LIMIT 1');
  if (!r) return { version: 0, config: DEFAULT_LIFECYCLE, updatedAt: null, actor: 'system' };
  return { version: Number(r.version), config: normalizeLifecycle(safeJson(r.config_json, DEFAULT_LIFECYCLE)), updatedAt: r.created_at, actor: r.actor };
}

export async function listLifecycleHistory(): Promise<LifecycleVersion[]> {
  await ensureDb();
  const rows = await all<HistRow>('SELECT * FROM sia_lifecycle_history ORDER BY version DESC');
  const use = await all<{ v: number; n: number }>('SELECT lifecycle_version AS v, COUNT(*) AS n FROM sia_events GROUP BY lifecycle_version');
  const inUse = new Map(use.map((u) => [Number(u.v), Number(u.n)]));
  const list: LifecycleVersion[] = rows.map((r) => ({
    version: Number(r.version), config: normalizeLifecycle(safeJson(r.config_json, DEFAULT_LIFECYCLE)), locked: Number(r.locked) === 1,
    actor: r.actor, summary: r.summary, applied_count: Number(r.applied_count), created_at: r.created_at, in_use: inUse.get(Number(r.version)) ?? 0,
  }));
  list.push({
    version: 0, config: DEFAULT_LIFECYCLE, locked: true, actor: 'system', summary: '系統預設週期',
    applied_count: inUse.get(0) ?? 0, created_at: null, in_use: inUse.get(0) ?? 0,
  });
  return list;
}

export interface AppliedEvent {
  id: string; name: string; event_date: string; branch_code: string; branch_name: string;
  prev_version: number; phase_before: string; current_version: number; phase_now: EventPhase;
}

/** 某版本套用到哪些活動（版本 0：目前仍使用系統預設的活動） */
export async function listAppliedEvents(version: number): Promise<AppliedEvent[]> {
  await ensureDb();
  const cycles = await getCycleMap();
  const today = taipeiDate();
  const rows = version === 0
    ? await all<Omit<AppliedEvent, 'phase_now'>>(
      `SELECT e.id, e.name, e.event_date, b.code AS branch_code, b.name AS branch_name, 0 AS prev_version, '' AS phase_before,
              e.lifecycle_version AS current_version
       FROM sia_events e JOIN sia_branches b ON b.id = e.branch_id WHERE e.lifecycle_version = 0 ORDER BY e.event_date DESC`)
    : await all<Omit<AppliedEvent, 'phase_now'>>(
      `SELECT e.id, e.name, e.event_date, b.code AS branch_code, b.name AS branch_name, a.prev_version, a.phase_before,
              e.lifecycle_version AS current_version
       FROM sia_lifecycle_events a JOIN sia_events e ON e.id = a.event_id JOIN sia_branches b ON b.id = e.branch_id
       WHERE a.version = ? ORDER BY e.event_date DESC`, [version]);
  return rows.map((r) => {
    const c = cycles.get(Number(r.current_version)) ?? DEFAULT_LIFECYCLE;
    return { ...r, prev_version: Number(r.prev_version), current_version: Number(r.current_version), phase_now: phaseOf(diffDays(today, r.event_date), c) };
  });
}

/**
 * 儲存為新版本：
 * - 鎖定預設值：依系統週期規則檢核；取消鎖定：不檢核，照輸入儲存
 * - 異動當下「尚未結案」的活動一起套用新週期；已結案的保留原週期
 * - 套用活動中尚未發送的推播依新天數重新排程
 */
export async function saveLifecycle(raw: unknown, actor = 'admin') {
  await ensureDb();
  const c = normalizeLifecycle(raw);
  if (c.locked) {
    const errs = validateLifecycle(c);
    if (Object.keys(errs).length) throw new LifecycleError(errs);
  }
  const cycles = await getCycleMap();
  const prev = await currentVersion();
  const version = prev.version + 1;
  const today = taipeiDate();

  const events = await all<{ id: string; event_date: string; lifecycle_version: number }>('SELECT id, event_date, lifecycle_version FROM sia_events');
  const applied: { id: string; event_date: string; prev: number; phase: string }[] = [];
  for (const e of events) {
    const old = cycles.get(Number(e.lifecycle_version)) ?? DEFAULT_LIFECYCLE;
    const phase = phaseOf(diffDays(today, e.event_date), old);
    if (phase !== 'closed') applied.push({ id: e.id, event_date: e.event_date, prev: Number(e.lifecycle_version), phase: phaseLabel(phase, old) }); // 以當時週期的名稱記錄
  }

  await run(`INSERT INTO sia_lifecycle_history (version, config_json, locked, actor, summary, applied_count) VALUES (?,?,?,?,?,?)`,
    [version, JSON.stringify(c), c.locked ? 1 : 0, actor, lifecycleSummary(c), applied.length]);
  await run(`INSERT INTO sia_parameters (key, value_json, updated_at) VALUES ('lifecycle', ?, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`, [JSON.stringify(c)]);

  let rescheduled = 0, cancelled = 0;
  for (const a of applied) {
    await run('UPDATE sia_events SET lifecycle_version = ? WHERE id = ?', [version, a.id]);
    await run('INSERT OR REPLACE INTO sia_lifecycle_events (version, event_id, prev_version, phase_before) VALUES (?,?,?,?)', [version, a.id, a.prev, a.phase]);
    const pend = await all<{ id: string; stage: Stage; status: string; error: string | null }>(
      `SELECT id, stage, status, error FROM sia_notifications WHERE event_id = ?
       AND (status = 'pending' OR (status = 'skipped' AND error = '此階段已關閉推播'))`, [a.id]);
    for (const n of pend) {
      const st = c.stages[n.stage];
      if (!st) continue;
      if (!st.notify) {
        if (n.status === 'pending') {
          await run(`UPDATE sia_notifications SET status = 'skipped', error = '此階段已關閉推播' WHERE id = ?`, [n.id]);
          cancelled++;
        }
        continue;
      }
      await run(`UPDATE sia_notifications SET status = 'pending', error = NULL, scheduled_at = ? WHERE id = ?`,
        [taipeiMorningIso(addDays(a.event_date, st.open ?? 0), c.remindHour), n.id]);
      rescheduled++;
    }
  }
  setActiveLifecycle(c);
  await audit(actor, 'lifecycle.update', `v${version}`,
    `${c.locked ? '鎖定預設值' : '自訂（不檢核）'}｜${lifecycleSummary(c)}｜套用 ${applied.length} 場活動、重排推播 ${rescheduled} 筆、取消 ${cancelled} 筆`);
  return { version, applied: applied.length, kept: events.length - applied.length, rescheduled, cancelled, lifecycle: c };
}

/** 活動所屬的週期設定 */
export async function cycleForEvent(eventId: string): Promise<Lifecycle> {
  const r = await one<{ v: number }>('SELECT lifecycle_version AS v FROM sia_events WHERE id = ?', [eventId]);
  const m = await getCycleMap();
  return m.get(Number(r?.v ?? 0)) ?? DEFAULT_LIFECYCLE;
}
