import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { getSettings } from './settings';
import { currentVersion, getCycleMap, getLifecycle } from './lifecycle';
import { DEFAULT_LIFECYCLE, type Lifecycle } from '@/lib/lifecycle';
import { getTemplate } from './templates';
import { templateIdForType } from './question-sets';
import type { EventPhase, SiaEvent, Stage, TemplateSchema } from '@/lib/types';
import { STAGES } from '@/lib/types';
import { eventPhase, stageStatus, type StageStatus } from '@/lib/timelock';
import { safeJson, taipeiDate } from '@/lib/util';
import { isEventId } from '@/lib/event-id';
import { DEFAULT_TEMPLATE_SCHEMA } from '@/lib/default-template';
import { HOST_BRANCH_ID } from '@/lib/host';

export interface EventWithStats extends SiaEvent {
  phase: EventPhase;
  counts: Record<Stage, number>;
  stages: Record<Stage, StageStatus>;
}

const BASE_SQL = `
  SELECT e.id, e.branch_id, COALESCE(e.scope, 'branch') AS scope,
         CASE WHEN e.scope = 'region' THEN '' ELSE b.code END AS branch_code,
         CASE WHEN e.scope = 'region' THEN '督導區活動' ELSE b.name END AS branch_name,
         CASE WHEN e.scope = 'region' THEN '全部督導區' ELSE r.name END AS region_name,
         e.name, e.type, e.event_date, e.expected_count, e.budget, e.location, e.city, e.district, e.description, e.lifecycle_version, e.legacy_id, e.template_id, t.name AS template_name, e.created_at,
         SUM(CASE WHEN s.stage='T0' THEN 1 ELSE 0 END) AS c0, SUM(CASE WHEN s.stage='T1' THEN 1 ELSE 0 END) AS c1,
         SUM(CASE WHEN s.stage='T2' THEN 1 ELSE 0 END) AS c2, SUM(CASE WHEN s.stage='T3' THEN 1 ELSE 0 END) AS c3
  FROM sia_events e
  LEFT JOIN sia_branches b ON b.id = e.branch_id
  LEFT JOIN sia_regions r ON r.id = b.region_id
  LEFT JOIN sia_templates t ON t.id = e.template_id
  LEFT JOIN sia_responses s ON s.event_id = e.id`;

type Raw = SiaEvent & { c0: number; c1: number; c2: number; c3: number };

export async function timeLockMode(): Promise<'strict' | 'demo'> {
  await getLifecycle(); // 載入後台設定的四階段週期，供時間鎖計算
  const s = await getSettings();
  return s.time_lock_mode === 'demo' ? 'demo' : 'strict';
}

function decorate(r: Raw, today: string, mode: 'strict' | 'demo', cycles: Map<number, Lifecycle>): EventWithStats {
  const { c0, c1, c2, c3, ...e } = r;
  // 每場活動依「自己套用的週期版本」計算時間鎖（已結案活動保留當時的週期）
  const c = cycles.get(Number(e.lifecycle_version ?? 0)) ?? DEFAULT_LIFECYCLE;
  return {
    ...e, expected_count: Number(e.expected_count), budget: Number(e.budget), lifecycle_version: Number(e.lifecycle_version ?? 0),
    phase: eventPhase(e.event_date, today, c),
    counts: { T0: Number(c0 ?? 0), T1: Number(c1 ?? 0), T2: Number(c2 ?? 0), T3: Number(c3 ?? 0) },
    stages: Object.fromEntries(STAGES.map((s) => [s, stageStatus(e.event_date, s, today, mode, c)])) as Record<Stage, StageStatus>,
  };
}

export async function listEvents(filter: { branchId?: string; scope?: 'branch' | 'region' } = {}): Promise<EventWithStats[]> {
  await ensureDb();
  const today = taipeiDate();
  const mode = await timeLockMode();
  const conds: string[] = []; const args: string[] = [];
  if (filter.branchId) { conds.push('e.branch_id = ?'); args.push(filter.branchId); }
  if (filter.scope) { conds.push("COALESCE(e.scope, 'branch') = ?"); args.push(filter.scope); }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const rows = await all<Raw>(`${BASE_SQL} ${where} GROUP BY e.id ORDER BY e.event_date DESC`, args);
  const cycles = await getCycleMap();
  return rows.map((r) => decorate(r, today, mode, cycles));
}

export async function getEvent(id: string): Promise<EventWithStats | null> {
  await ensureDb();
  // 舊代碼（如 EV-3MON01）也找得到：已印出的 QR Code、已發出的 LINE 連結不會失效
  const r = await one<Raw>(`${BASE_SQL} WHERE e.id = ? OR UPPER(e.legacy_id) = UPPER(?) GROUP BY e.id`, [id, id]);
  if (!r || !r.id) return null;
  return decorate(r, taipeiDate(), await timeLockMode(), await getCycleMap());
}

/** 取得活動建立當下凍結的模板快照，避免模板改版影響進行中的活動 */
export async function getEventSchema(id: string): Promise<TemplateSchema | null> {
  const r = await one<{ template_snapshot: string }>('SELECT template_snapshot FROM sia_events WHERE id = ? OR UPPER(legacy_id) = UPPER(?)', [id, id]);
  return r ? safeJson<TemplateSchema>(r.template_snapshot, DEFAULT_TEMPLATE_SCHEMA) : null;
}

/** 新活動代碼：今天（台北）YYYYMMDD-當日序號 */
export async function nextEventId(): Promise<string> {
  const day = taipeiDate().replace(/-/g, '');
  // 也要比對封存區：刪除過的代碼不再重複使用，日後復原才不會撞號
  const r = await one<{ id: string }>(
    `SELECT id FROM (SELECT id FROM sia_events WHERE id LIKE ? UNION ALL SELECT event_id AS id FROM sia_event_archive WHERE event_id LIKE ?)
     ORDER BY id DESC LIMIT 1`, [`${day}-%`, `${day}-%`]);
  const n = r && isEventId(r.id) ? Number(r.id.slice(9)) + 1 : 1;
  return `${day}-${String(n).padStart(4, '0')}`;
}

/** 代碼正規化：舊代碼（如 EV-3MON01）自動對應到新代碼；找不到回傳 null */
export async function canonicalEventId(id: string): Promise<string | null> {
  const key = decodeURIComponent(id).trim().toUpperCase();
  await ensureDb();
  const r = await one<{ id: string }>('SELECT id FROM sia_events WHERE id = ? OR UPPER(legacy_id) = ? LIMIT 1', [key, key]);
  return r?.id ?? null;
}

export async function createEvent(branchId: string, input: {
  name: string; type: string; event_date: string; expected_count: number; budget: number; city: string; district: string; description: string; template_id: string;
}, scope: 'branch' | 'region' = 'branch'): Promise<string> {
  // 問卷模板由活動類型決定（VEGRUN／地球日／蔬食評鑑各自的 8 份模板組合）
  const tpl = await getTemplate((await templateIdForType(input.type)) ?? input.template_id);
  if (!tpl || !tpl.active) throw new Error('TEMPLATE_UNAVAILABLE');
  const version = (await currentVersion()).version;
  // 同一時間有人建立活動時序號可能撞號：重新取號再試
  for (let attempt = 0; ; attempt++) {
    const id = await nextEventId();
    try {
      await run(`INSERT INTO sia_events (id, branch_id, name, type, event_date, expected_count, budget, location, city, district, description, lifecycle_version, template_id, template_snapshot, scope)
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, scope === 'region' ? HOST_BRANCH_ID : branchId, input.name, input.type, input.event_date, input.expected_count, input.budget, `${input.city}${input.district}`,
         input.city, input.district, input.description, version, tpl.id, JSON.stringify(tpl.schema), scope]);
      return id;
    } catch (e) {
      if (attempt >= 4 || !/UNIQUE|PRIMARY/i.test(String((e as Error).message))) throw e;
    }
  }
}

export function surveyPath(eventId: string, stage: Stage): string {
  return `/survey/${eventId}/${stage}`;
}
