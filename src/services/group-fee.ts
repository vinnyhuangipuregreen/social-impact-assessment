import { all, batch } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { DEFAULT_GROUP_FEE, type GroupFee, checkFeeFormat, checkFeeUnit } from '@/lib/group-fee';

const K = { format: 'group_fee_format', unit: 'group_fee_unit' };
const ACTION = 'group_fee.update';

export class FeeError extends Error {
  constructor(message: string, public fields: Record<string, string> = {}) { super(message); }
}

/** 目前的植樹功德金設定（未設定時用預設值：8171{活動日期}{督導區代碼}、1500） */
export async function getGroupFee(): Promise<GroupFee> {
  await ensureDb();
  const rows = await all<{ key: string; value: string }>('SELECT key, value FROM sia_settings WHERE key IN (?,?)', [K.format, K.unit]);
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const unit = Number(m[K.unit]);
  return { format: m[K.format] || DEFAULT_GROUP_FEE.format, unit: m[K.unit] != null && Number.isFinite(unit) ? unit : DEFAULT_GROUP_FEE.unit };
}

export interface FeeChange { id: number; actor: string; created_at: string; changes: { field: string; before: string; after: string }[] }

/** 變更紀錄（新到舊） */
export async function groupFeeHistory(limit = 50): Promise<FeeChange[]> {
  await ensureDb();
  const rows = await all<{ id: number; actor: string; detail: string; created_at: string }>(
    'SELECT id, actor, detail, created_at FROM sia_audit_logs WHERE action = ? ORDER BY id DESC LIMIT ?', [ACTION, limit]);
  return rows.map((r) => {
    let changes: FeeChange['changes'] = [];
    try { changes = JSON.parse(r.detail); } catch { /* 舊格式 */ }
    return { id: r.id, actor: r.actor, created_at: r.created_at, changes };
  });
}

/** 儲存設定；有變更才寫入，並在同一批次記錄「變更資料」與「變更日期時間」 */
export async function saveGroupFee(input: GroupFee, actor = 'admin'): Promise<{ fee: GroupFee; changed: boolean }> {
  const next: GroupFee = { format: input.format.trim(), unit: Number(input.unit) };
  const fields: Record<string, string> = {};
  const fe = checkFeeFormat(next.format); if (fe) fields.format = fe;
  const ue = checkFeeUnit(next.unit); if (ue) fields.unit = ue;
  if (Object.keys(fields).length) throw new FeeError(Object.values(fields)[0], fields);
  const cur = await getGroupFee();
  const changes: FeeChange['changes'] = [];
  if (cur.format !== next.format) changes.push({ field: '帳號格式', before: cur.format, after: next.format });
  if (cur.unit !== next.unit) changes.push({ field: '植樹功德金（單筆）', before: String(cur.unit), after: String(next.unit) });
  if (!changes.length) return { fee: cur, changed: false };
  const up = `INSERT INTO sia_settings (key, value, updated_at) VALUES (?,?,datetime('now'))
              ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`;
  await batch([
    { sql: up, args: [K.format, next.format] },
    { sql: up, args: [K.unit, String(next.unit)] },
    { sql: 'INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)', args: [actor, ACTION, 'group_fee', JSON.stringify(changes)] },
  ]);
  return { fee: next, changed: true };
}
