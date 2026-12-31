import { all, batch, one } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { type GroupFee, checkFeeFormat, checkFeeUnit } from '@/lib/group-fee';
import { typeByKeyDb, typeByLabelDb, typeRows } from './event-type-store';

/** 功德金（後台「參數設定」→「功德金」，依活動類型設定匯款帳號格式與單筆金額） */
const ACTION = 'group_fee.update';

export class FeeError extends Error {
  constructor(message: string, public fields: Record<string, string> = {}, public status = 422) { super(message); }
}

export interface TypeFee { key: string; label: string; fee: GroupFee | null; updated_at: string }
type Row = { event_type: string; format: string; unit: number; legacy: number; updated_at: string };

async function feeRows(): Promise<Map<string, Row>> {
  try { return new Map((await all<Row>('SELECT * FROM sia_type_fees')).map((r) => [r.event_type, r])); } catch { return new Map(); }
}
const toFee = (r?: Row): GroupFee | null => (r ? { format: r.format, unit: Number(r.unit) } : null);

/** 全部活動類型的功德金設定（依活動類型順序；未設定為 null） */
export async function listTypeFees(): Promise<TypeFee[]> {
  await ensureDb();
  const [types, m] = await Promise.all([typeRows(), feeRows()]);
  return types.map((t) => ({ key: t.key, label: t.label, fee: toFee(m.get(t.key)), updated_at: m.get(t.key)?.updated_at ?? '' }));
}

/** 依活動類型名稱取得功德金設定（督導區活動用）；未設定為 null */
export async function feeForType(label: string): Promise<GroupFee | null> {
  await ensureDb();
  const t = await typeByLabelDb(label);
  if (!t) return null;
  return toFee((await feeRows()).get(t.key));
}

export interface FeeChange { id: number; actor: string; created_at: string; changes: { field: string; before: string; after: string }[] }

/** 某活動類型的變更紀錄（新到舊）；沿用全站設定的類型一併列出改版前的全站變更紀錄 */
export async function groupFeeHistory(key: string, limit = 50): Promise<FeeChange[]> {
  await ensureDb();
  const legacy = await one<{ legacy: number }>('SELECT legacy FROM sia_type_fees WHERE event_type = ?', [key]);
  const rows = await all<{ id: number; actor: string; detail: string; created_at: string }>(
    `SELECT id, actor, detail, created_at FROM sia_audit_logs WHERE action = ? AND (target = ? ${Number(legacy?.legacy) === 1 ? "OR target = 'group_fee'" : ''}) ORDER BY id DESC LIMIT ?`,
    [ACTION, key, limit]);
  return rows.map((r) => {
    let changes: FeeChange['changes'] = [];
    try { changes = JSON.parse(r.detail); } catch { /* 舊格式 */ }
    return { id: r.id, actor: r.actor, created_at: r.created_at, changes };
  });
}

/** 儲存某活動類型的功德金；有變更才寫入，並在同一批次記錄「變更資料」與「變更日期時間」 */
export async function saveGroupFee(key: string, input: GroupFee, actor = 'admin'): Promise<{ fee: GroupFee; changed: boolean }> {
  await ensureDb();
  const t = await typeByKeyDb(key);
  if (!t) throw new FeeError('找不到這個活動類型', {}, 404);
  const next: GroupFee = { format: input.format.trim(), unit: Number(input.unit) };
  const fields: Record<string, string> = {};
  const fe = checkFeeFormat(next.format); if (fe) fields.format = fe;
  const ue = checkFeeUnit(next.unit); if (ue) fields.unit = ue;
  if (Object.keys(fields).length) throw new FeeError(Object.values(fields)[0], fields);
  const cur = toFee((await feeRows()).get(key));
  const changes: FeeChange['changes'] = [];
  if (cur?.format !== next.format) changes.push({ field: '帳號格式', before: cur?.format ?? '（未設定）', after: next.format });
  if (cur?.unit !== next.unit) changes.push({ field: '功德金（單筆）', before: cur ? String(cur.unit) : '（未設定）', after: String(next.unit) });
  if (!changes.length) return { fee: next, changed: false };
  await batch([
    { sql: `INSERT INTO sia_type_fees (event_type, format, unit, updated_at) VALUES (?,?,?,datetime('now'))
            ON CONFLICT(event_type) DO UPDATE SET format = excluded.format, unit = excluded.unit, updated_at = excluded.updated_at`, args: [key, next.format, next.unit] },
    { sql: 'INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)', args: [actor, ACTION, key, JSON.stringify(changes)] },
  ]);
  return { fee: next, changed: true };
}
