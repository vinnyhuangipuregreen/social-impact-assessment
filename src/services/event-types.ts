import { all, batch, one } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { STAGES, type Role } from '@/lib/types';
import { setId, setName, syncTypeTemplate } from './question-sets';
import { typeRows } from './event-type-store';

/** 活動類型設定（後台「參數設定」→「活動類型」）：新增、修改、刪除、調整順序 */
export interface EventTypeItem { key: string; label: string; template_id: string; base_key: string; sort_order: number; updated_at: string; events: number; base_label: string }

export class EventTypeError extends Error {
  constructor(message: string, public status = 422, public fields: Record<string, string> = {}) { super(message); }
}
export const TYPE_LABEL_MAX = 40;
const ROLES: Role[] = ['general', 'cadre'];

export async function listEventTypes(): Promise<EventTypeItem[]> {
  await ensureDb();
  const [rows, counts] = await Promise.all([typeRows(), all<{ type: string; template_id: string }>('SELECT type, template_id FROM sia_events')]);
  // 已建立活動：活動類型相同，或使用這個類型的問卷模板（含舊類型名稱的活動）
  const used = (t: { label: string; template_id: string }) => counts.filter((e) => e.type === t.label || e.template_id === t.template_id).length;
  return rows.map((t) => ({ ...t, events: used(t), base_label: rows.find((x) => x.key === t.base_key)?.label ?? '' }));
}

function cleanLabel(raw: string): string {
  const v = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!v) throw new EventTypeError('請輸入活動類型名稱', 422, { label: '請輸入活動類型名稱' });
  if (v.length > TYPE_LABEL_MAX) throw new EventTypeError(`活動類型名稱最多 ${TYPE_LABEL_MAX} 個字`, 422, { label: `最多 ${TYPE_LABEL_MAX} 個字` });
  return v;
}
async function assertUnique(label: string, exceptKey = '') {
  const dup = await one<{ key: string }>('SELECT key FROM sia_event_types WHERE label = ? AND key <> ?', [label, exceptKey]);
  if (dup) throw new EventTypeError(`活動類型「${label}」已存在`, 409, { label: '此活動類型已存在' });
}

/** 新增：複製指定活動類型的 8 份問卷模板（4 週期 × 2 身分），之後可到「問卷模板庫」修改 */
export async function createEventType(rawLabel: string, copyFrom: string, actor = 'admin'): Promise<EventTypeItem[]> {
  await ensureDb();
  const label = cleanLabel(rawLabel);
  await assertUnique(label);
  const src = await one<{ key: string; label: string; base_key: string }>('SELECT key, label, base_key FROM sia_event_types WHERE key = ?', [copyFrom]);
  if (!src) throw new EventTypeError('請選擇要複製的問卷模板', 422, { copy_from: '請選擇要複製的問卷模板' });
  const key = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
  const templateId = `TPL-${key.toUpperCase()}`;
  const max = await one<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM sia_event_types');
  const sets = await all<{ stage: string; role: Role; description: string; questions_json: string; default_json: string | null; default_description: string | null }>(
    'SELECT stage, role, description, questions_json, default_json, default_description FROM sia_question_sets WHERE event_type = ?', [src.key]);
  const stmts: { sql: string; args: (string | number)[] }[] = [
    { sql: 'INSERT INTO sia_event_types (key, label, template_id, base_key, sort_order) VALUES (?,?,?,?,?)', args: [key, label, templateId, src.base_key, Number(max?.m ?? 0) + 10] },
  ];
  for (const s of STAGES) for (const r of ROLES) {
    const from = sets.find((x) => x.stage === s && x.role === r);
    stmts.push({ sql: 'INSERT INTO sia_question_sets (id, event_type, stage, role, name, description, questions_json, updated_by, default_json, default_description) VALUES (?,?,?,?,?,?,?,?,?,?)',
      args: [setId(key, s, r), key, s, r, setName(label, s, r), from?.description ?? '', from?.questions_json ?? '[]', actor,
        from?.default_json ?? from?.questions_json ?? '[]', from?.default_description ?? from?.description ?? ''] });
  }
  await batch(stmts);
  await syncTypeTemplate(key);
  await audit(actor, 'event_type.create', key, `${label}（問卷模板複製自 ${src.label}）`);
  return listEventTypes();
}

/** 修改名稱：已建立活動的活動類型、問卷模板名稱一併更新 */
export async function renameEventType(key: string, rawLabel: string, actor = 'admin'): Promise<{ types: EventTypeItem[]; updated: number }> {
  await ensureDb();
  const cur = await one<{ label: string }>('SELECT label FROM sia_event_types WHERE key = ?', [key]);
  if (!cur) throw new EventTypeError('找不到這個活動類型', 404);
  const label = cleanLabel(rawLabel);
  if (label === cur.label) return { types: await listEventTypes(), updated: 0 };
  await assertUnique(label, key);
  const used = await one<{ c: number }>('SELECT COUNT(*) AS c FROM sia_events WHERE type = ?', [cur.label]);
  const stmts: { sql: string; args: (string | number)[] }[] = [
    { sql: "UPDATE sia_event_types SET label = ?, updated_at = datetime('now') WHERE key = ?", args: [label, key] },
    { sql: "UPDATE sia_events SET type = ? WHERE type = ?", args: [label, cur.label] },
  ];
  for (const s of STAGES) for (const r of ROLES) stmts.push({ sql: 'UPDATE sia_question_sets SET name = ? WHERE id = ?', args: [setName(label, s, r), setId(key, s, r)] });
  await batch(stmts);
  await syncTypeTemplate(key);
  await audit(actor, 'event_type.update', key, `${cur.label} → ${label}`);
  return { types: await listEventTypes(), updated: Number(used?.c ?? 0) };
}

/** 刪除：已有活動使用的類型不能刪除；刪除時一併移除它的 8 份問卷模板 */
export async function deleteEventType(key: string, actor = 'admin'): Promise<EventTypeItem[]> {
  await ensureDb();
  const cur = await one<{ label: string; template_id: string }>('SELECT label, template_id FROM sia_event_types WHERE key = ?', [key]);
  if (!cur) throw new EventTypeError('找不到這個活動類型', 404);
  const cnt = await one<{ c: number }>('SELECT COUNT(*) AS c FROM sia_event_types');
  if (Number(cnt?.c ?? 0) <= 1) throw new EventTypeError('至少要保留 1 個活動類型');
  const used = await one<{ c: number }>('SELECT COUNT(*) AS c FROM sia_events WHERE type = ? OR template_id = ?', [cur.label, cur.template_id]);
  if (Number(used?.c ?? 0) > 0) throw new EventTypeError(`「${cur.label}」已有 ${used!.c} 場活動使用，無法刪除`, 409);
  const stmts: { sql: string; args: (string | number)[] }[] = [
    { sql: 'DELETE FROM sia_event_types WHERE key = ?', args: [key] },
    { sql: 'DELETE FROM sia_question_sets WHERE event_type = ?', args: [key] },
    { sql: 'DELETE FROM sia_templates WHERE id = ?', args: [cur.template_id] },
    { sql: 'DELETE FROM sia_type_sizes WHERE event_type = ?', args: [key] },
    { sql: 'DELETE FROM sia_type_fees WHERE event_type = ?', args: [key] },
  ];
  await batch(stmts);
  await audit(actor, 'event_type.delete', key, cur.label);
  return listEventTypes();
}

export async function reorderEventTypes(keys: string[], actor = 'admin'): Promise<EventTypeItem[]> {
  await ensureDb();
  const cur = await all<{ key: string }>('SELECT key FROM sia_event_types');
  const set = new Set(cur.map((r) => r.key));
  if (keys.length !== set.size || new Set(keys).size !== keys.length || keys.some((k) => !set.has(k))) throw new EventTypeError('活動類型清單已被變更，請重新整理後再調整順序', 409);
  await batch(keys.map((k, i) => ({ sql: "UPDATE sia_event_types SET sort_order = ?, updated_at = datetime('now') WHERE key = ?", args: [(i + 1) * 10, k] })));
  await audit(actor, 'event_type.reorder', '', keys.join(','));
  return listEventTypes();
}
