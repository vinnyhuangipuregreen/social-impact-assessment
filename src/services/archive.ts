import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { nextEventId } from './events';
import { EventAdminError } from './event-admin';
import { safeJson } from '@/lib/util';
import { STAGES, type Stage } from '@/lib/types';
import { typeByKeyDb, typeByLabelDb, typeRows } from './event-type-store';

/** 封存資料內容（刪除活動時寫入） */
interface ArchivePayload {
  event: Record<string, unknown>;
  responses: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
  cycles: Record<string, unknown>[];
  /** 督導區活動：團報設定、團報主檔與名單 */
  groupInfo?: Record<string, unknown>[];
  groupRegs?: Record<string, unknown>[];
  groupMembers?: Record<string, unknown>[];
  /** SROI 填報（實際參加人數、補登時數、人工成果） */
  sroiInputs?: Record<string, unknown>[];
}

/** 封存區分開：分會活動管理／督導區活動管理各自的封存區 */
export type ArchiveScope = 'branch' | 'region';
const SCOPE_SQL = "COALESCE(json_extract(a.payload_json, '$.event.scope'), 'branch') = ?";

export interface ArchiveRow {
  id: string; event_id: string; event_name: string; branch_code: string; responses: number; reason: string;
  deleted_by: string; deleted_at: string; restored_at: string | null; restored_by: string | null; restored_event_id: string | null;
  branch_name: string; event_date: string; type: string; notifications: number;
  stage_counts: Record<Stage, number>; scope: ArchiveScope; group_regs: number; group_members: number;
}

function summarize(row: Omit<ArchiveRow, 'branch_name' | 'event_date' | 'type' | 'notifications' | 'stage_counts' | 'scope' | 'group_regs' | 'group_members'> & { payload_json: string }): ArchiveRow {
  const p = safeJson<ArchivePayload>(row.payload_json, { event: {}, responses: [], notifications: [], cycles: [] });
  const stage_counts = Object.fromEntries(STAGES.map((s) => [s, p.responses.filter((r) => r.stage === s).length])) as Record<Stage, number>;
  const { payload_json: _omit, ...rest } = row;
  void _omit;
  return {
    ...rest, responses: Number(rest.responses),
    branch_name: String(p.event.branch_name ?? ''), event_date: String(p.event.event_date ?? ''), type: String(p.event.type ?? ''),
    notifications: p.notifications.length, stage_counts,
    scope: p.event.scope === 'region' ? 'region' : 'branch', group_regs: p.groupRegs?.length ?? 0, group_members: p.groupMembers?.length ?? 0,
  };
}

export async function listArchives(scope?: ArchiveScope): Promise<ArchiveRow[]> {
  await ensureDb();
  const rows = await all<Parameters<typeof summarize>[0]>(
    `SELECT a.*, b.name AS branch_name_now FROM sia_event_archive a
     LEFT JOIN sia_branches b ON b.code = a.branch_code ${scope ? `WHERE ${SCOPE_SQL}` : ''} ORDER BY a.deleted_at DESC`, scope ? [scope] : []);
  return rows.map((r) => {
    const s = summarize(r);
    return { ...s, branch_name: s.branch_name || String((r as unknown as { branch_name_now?: string }).branch_name_now ?? '') };
  });
}

export async function archiveCount(scope?: ArchiveScope): Promise<number> {
  await ensureDb();
  const r = await one<{ n: number }>(`SELECT COUNT(*) AS n FROM sia_event_archive a WHERE a.restored_at IS NULL ${scope ? `AND ${SCOPE_SQL}` : ''}`, scope ? [scope] : []);
  return Number(r?.n ?? 0);
}

async function loadArchive(id: string) {
  const a = await one<{ id: string; event_id: string; event_name: string; payload_json: string; restored_at: string | null }>(
    'SELECT id, event_id, event_name, payload_json, restored_at FROM sia_event_archive WHERE id = ?', [id]);
  if (!a) throw new EventAdminError('NOT_FOUND', '找不到這筆封存資料', 404);
  return { ...a, payload: safeJson<ArchivePayload>(a.payload_json, { event: {}, responses: [], notifications: [], cycles: [] }) };
}

/** 只寫入目前資料表存在的欄位（日後欄位增減也能復原） */
async function insertRow(table: string, row: Record<string, unknown>, override: Record<string, unknown> = {}) {
  const cols = (await all<{ name: string }>(`PRAGMA table_info(${table})`)).map((c) => c.name);
  const data = { ...row, ...override };
  const use = cols.filter((c) => c in data);
  await run(`INSERT INTO ${table} (${use.join(', ')}) VALUES (${use.map(() => '?').join(', ')})`,
    use.map((c) => (data[c] === undefined ? null : (data[c] as string | number | null))));
}

/**
 * 復原：把封存的活動、填答、推播、週期紀錄寫回
 * - 原代碼已被使用時，自動改用新代碼（舊代碼記為 legacy_id，舊連結仍可用）
 * - 參加者已不存在的填答／推播會略過並回報數量
 */
export async function restoreArchive(id: string, actor = 'admin') {
  await ensureDb();
  const a = await loadArchive(id);
  if (a.restored_at) throw new EventAdminError('RESTORED', '這筆封存資料已經復原過了', 409);
  const ev = a.payload.event;
  if (!ev || !ev.id) throw new EventAdminError('BROKEN', '封存資料不完整，無法復原', 422);

  const branch = await one<{ id: string }>('SELECT id FROM sia_branches WHERE id = ?', [String(ev.branch_id)]);
  if (!branch) throw new EventAdminError('BRANCH', '原主辦分會已不存在，無法復原。請先在「分會帳號管理」恢復該分會。', 422);
  // 原模板已刪除（例如舊版模板）時，改掛到活動類型的模板；活動自己的問卷快照仍原封不動
  let tpl = await one<{ id: string }>('SELECT id FROM sia_templates WHERE id = ?', [String(ev.template_id)]);
  if (!tpl) {
    const t = (await typeByLabelDb(String(ev.type ?? ''))) ?? (await typeByKeyDb(String(ev.type ?? ''))) ?? (await typeRows())[0];
    tpl = await one<{ id: string }>('SELECT id FROM sia_templates WHERE id = ?', [t.template_id]);
    if (!tpl) throw new EventAdminError('TEMPLATE', '找不到可套用的問卷模板，無法復原。', 422);
    ev.template_id = tpl.id;
  }

  let eventId = String(ev.id);
  const taken = await one<{ id: string }>('SELECT id FROM sia_events WHERE id = ?', [eventId]);
  let legacy = ev.legacy_id ?? null;
  if (taken) {
    legacy = legacy ?? eventId;
    eventId = await nextEventId();
  }
  if (legacy) {
    const dup = await one<{ id: string }>('SELECT id FROM sia_events WHERE UPPER(legacy_id) = UPPER(?)', [String(legacy)]);
    if (dup) legacy = null; // 舊代碼已被其他活動使用時不重複指定
  }
  await insertRow('sia_events', ev, { id: eventId, legacy_id: legacy });

  const participants = new Set((await all<{ id: string }>('SELECT id FROM sia_participants')).map((p) => p.id));
  let responses = 0, notifications = 0, skipped = 0;
  for (const r of a.payload.responses) {
    if (!participants.has(String(r.participant_id))) { skipped++; continue; }
    await insertRow('sia_responses', r, { event_id: eventId });
    responses++;
  }
  for (const n of a.payload.notifications) {
    if (!participants.has(String(n.participant_id))) { skipped++; continue; }
    await insertRow('sia_notifications', n, { event_id: eventId });
    notifications++;
  }
  for (const c of a.payload.cycles) {
    await insertRow('sia_lifecycle_events', c, { event_id: eventId }).catch(() => undefined);
  }
  // 督導區活動：團報設定、團報主檔與名單（督導區帳號已不存在的團報略過）
  let regs = 0;
  if (a.payload.groupInfo?.length || a.payload.groupRegs?.length) {
    for (const g of a.payload.groupInfo ?? []) await insertRow('sia_region_event_info', g, { event_id: eventId }).catch(() => undefined);
    const regions = new Set((await all<{ id: string }>('SELECT id FROM sia_regions')).map((r) => r.id));
    const keep = new Set<string>();
    for (const g of a.payload.groupRegs ?? []) {
      if (!regions.has(String(g.region_id))) { skipped++; continue; }
      await insertRow('sia_group_regs', g, { event_id: eventId });
      keep.add(String(g.id)); regs++;
    }
    for (const m of a.payload.groupMembers ?? []) if (keep.has(String(m.reg_id))) await insertRow('sia_group_members', m).catch(() => undefined);
  }
  for (const s of a.payload.sroiInputs ?? []) await insertRow('sia_event_sroi', s, { event_id: eventId }).catch(() => undefined);
  await run(`UPDATE sia_event_archive SET restored_at = datetime('now'), restored_by = ?, restored_event_id = ? WHERE id = ?`, [actor, eventId, id]);
  await audit(actor, 'event.restore', eventId,
    `${a.event_name}：復原 ${responses} 份填答、${notifications} 筆推播${regs ? `、${regs} 筆團報` : ''}${skipped ? `、略過 ${skipped} 筆（參加者或督導區帳號已不存在）` : ''}${eventId !== a.event_id ? `；原代碼 ${a.event_id} 已被使用，改為 ${eventId}` : ''}`);
  return { eventId, responses, notifications, skipped, renamed: eventId !== a.event_id, regs, scope: ev.scope === 'region' ? 'region' : 'branch' };
}

/** 永久刪除封存資料（無法再復原），需輸入活動代碼確認 */
export async function purgeArchive(id: string, confirm: string, actor = 'admin') {
  await ensureDb();
  const a = await loadArchive(id);
  if (confirm.trim().toUpperCase() !== a.event_id.toUpperCase()) {
    throw new EventAdminError('CONFIRM', '請輸入正確的活動代碼以確認永久刪除', 422, { confirm: '活動代碼不一致' });
  }
  await run('DELETE FROM sia_event_archive WHERE id = ?', [id]);
  await audit(actor, 'archive.purge', a.event_id, `${a.event_name}：封存資料已永久刪除（${a.payload.responses.length} 份填答）`);
  return { purged: true };
}
