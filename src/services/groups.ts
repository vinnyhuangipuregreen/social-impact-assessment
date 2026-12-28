import { all, one, run, batch } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { clean } from './branch-import';
import { GROUP_COLUMNS, type GroupInput, ZIP_RE, groupId, normGeo } from '@/lib/groups';
import { isValidDistrict, TW_CITIES } from '@/lib/tw-geo';

export interface Group extends GroupInput {
  id: string; active: boolean; branches: number;
  created_at: string; updated_at: string; deactivated_at: string | null; deactivated_reason: string;
}

export class GroupError extends Error {
  constructor(message: string, public details: string[] = [], public status = 422) { super(message); }
}

/** 團體清單（含隸屬分會數：分會帳號的「隸屬團體名稱」與團體名稱相同者） */
export async function listGroups(): Promise<Group[]> {
  await ensureDb();
  const rows = await all<Omit<Group, 'active'> & { active: number }>(
    `SELECT g.*, (SELECT COUNT(*) FROM sia_branches b WHERE b.temple = g.name AND b.active = 1 AND b.code NOT LIKE 'HQ-%') AS branches
     FROM sia_groups g`);
  return rows.map((r) => ({ ...r, active: Number(r.active) === 1, branches: Number(r.branches) }));
}

/** 欄位檢查（新增、修改、匯入共用）；回傳整理後的資料或錯誤訊息 */
export function checkGroup(raw: GroupInput, where = ''): { value: GroupInput; errors: string[] } {
  const value: GroupInput = {
    name: raw.name.trim(), zip: raw.zip.replace(/\s|-/g, ''), city: normGeo(raw.city), district: normGeo(raw.district), address: raw.address.trim(),
  };
  const errors: string[] = [];
  const at = where ? `${where}：` : '';
  if (!value.name) errors.push(`${at}團體名稱不可空白`);
  if (value.name.length > 60) errors.push(`${at}團體名稱太長（60 字以內）`);
  if (value.zip && !ZIP_RE.test(value.zip)) errors.push(`${at}郵遞區號「${raw.zip}」格式不正確（3 碼、5 碼或 3+3 共 6 碼數字）`);
  if (!value.city) errors.push(`${at}縣市不可空白`);
  else if (!TW_CITIES.includes(value.city)) errors.push(`${at}縣市「${raw.city}」不正確`);
  else if (!value.district) errors.push(`${at}地區不可空白`);
  else if (!isValidDistrict(value.city, value.district)) errors.push(`${at}地區「${raw.district}」不屬於${value.city}`);
  if (value.address.length > 200) errors.push(`${at}地址太長（200 字以內）`);
  return { value, errors };
}

async function nameTaken(name: string, exceptId = ''): Promise<boolean> {
  return !!(await one('SELECT id FROM sia_groups WHERE name = ? AND id <> ?', [name, exceptId]));
}

async function freeId(name: string): Promise<string> {
  let id = groupId(name);
  for (let i = 2; await one('SELECT id FROM sia_groups WHERE id = ?', [id]); i++) id = `${groupId(name)}-${i}`;
  return id;
}

export async function createGroup(input: GroupInput, actor = 'admin'): Promise<string> {
  await ensureDb();
  const { value, errors } = checkGroup(input);
  if (errors.length) throw new GroupError(errors[0], errors);
  if (await nameTaken(value.name)) throw new GroupError(`團體「${value.name}」已存在`, [], 409);
  const id = await freeId(value.name);
  await run('INSERT INTO sia_groups (id, name, zip, city, district, address) VALUES (?,?,?,?,?,?)',
    [id, value.name, value.zip, value.city, value.district, value.address]);
  await audit(actor, 'group.create', id, value.name);
  return id;
}

/** 修改團體；改名時一併更新分會帳號的「隸屬團體名稱」，讓分會仍歸在這個團體下 */
export async function updateGroup(id: string, input: GroupInput, actor = 'admin'): Promise<{ renamedBranches: number }> {
  await ensureDb();
  const cur = await one<{ name: string }>('SELECT name FROM sia_groups WHERE id = ?', [id]);
  if (!cur) throw new GroupError('找不到這個團體', [], 404);
  const { value, errors } = checkGroup(input);
  if (errors.length) throw new GroupError(errors[0], errors);
  if (await nameTaken(value.name, id)) throw new GroupError(`團體「${value.name}」已存在`, [], 409);
  await run(`UPDATE sia_groups SET name = ?, zip = ?, city = ?, district = ?, address = ?, updated_at = datetime('now') WHERE id = ?`,
    [value.name, value.zip, value.city, value.district, value.address, id]);
  let renamedBranches = 0;
  if (cur.name !== value.name) {
    renamedBranches = await run(`UPDATE sia_branches SET temple = ?, updated_at = datetime('now') WHERE temple = ?`, [value.name, cur.name]);
  }
  await audit(actor, 'group.update', id, cur.name === value.name ? value.name : `${cur.name} → ${value.name}`);
  return { renamedBranches };
}

export async function setGroupActive(id: string, active: boolean, actor = 'admin'): Promise<void> {
  await ensureDb();
  const n = await run(active
    ? `UPDATE sia_groups SET active = 1, deactivated_at = NULL, deactivated_reason = '', updated_at = datetime('now') WHERE id = ?`
    : `UPDATE sia_groups SET active = 0, deactivated_at = datetime('now'), deactivated_reason = 'manual', updated_at = datetime('now') WHERE id = ?`, [id]);
  if (!n) throw new GroupError('找不到這個團體', [], 404);
  await audit(actor, active ? 'group.enable' : 'group.disable', id);
}

/* ───────────── 批次匯入（格式同 團體_20261228.xlsx） ───────────── */

export interface GroupRow extends GroupInput { row: number }
export interface GroupImportPreview {
  total: number; unchanged: number; warnings: string[];
  created: string[]; updated: { name: string; fields: string[] }[]; reactivated: string[]; deactivated: { name: string; branches: number }[]; keptManualOff: string[];
}

type Col = (typeof GROUP_COLUMNS)[number];
/** 標題容許半形括號或沒有「（3+3）」 */
const ALIAS: Record<string, Col> = { 郵遞區號: '郵遞區號（3+3）', '郵遞區號(3+3)': '郵遞區號（3+3）' };

export async function parseGroupXlsx(buf: ArrayBuffer): Promise<GroupRow[]> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch { throw new GroupError('無法讀取檔案，請上傳 Excel（.xlsx）格式的團體檔'); }
  const ws = wb.worksheets[0];
  if (!ws) throw new GroupError('檔案裡沒有工作表');
  const head = new Map<Col, number>();
  ws.getRow(1).eachCell((c, i) => {
    const t = clean(c.value).replace(/\s/g, '');
    const col = ((GROUP_COLUMNS as readonly string[]).includes(t) ? t : ALIAS[t]) as Col | undefined;
    if (col && !head.has(col)) head.set(col, i);
  });
  const missing = GROUP_COLUMNS.filter((c) => !head.has(c));
  if (missing.length) throw new GroupError(`第一列缺少欄位：${missing.join('、')}`, [`需要的欄位：${GROUP_COLUMNS.join('、')}`]);

  const rows: GroupRow[] = [];
  const errors: string[] = [];
  const seen = new Map<string, number>();
  ws.eachRow((r, n) => {
    if (n === 1) return;
    const g = (c: Col) => clean(r.getCell(head.get(c)!).value);
    const raw: GroupInput = { name: g('團體名稱'), zip: g('郵遞區號（3+3）'), city: g('縣市'), district: g('地區'), address: g('地址') };
    if (Object.values(raw).every((v) => !v)) return; // 空白列
    const { value, errors: e } = checkGroup(raw, `第 ${n} 列`);
    errors.push(...e);
    if (value.name && seen.has(value.name)) errors.push(`第 ${n} 列：團體名稱「${value.name}」與第 ${seen.get(value.name)} 列重複`);
    else if (value.name) seen.set(value.name, n);
    rows.push({ row: n, ...value });
  });
  if (errors.length) throw new GroupError(`檔案有 ${errors.length} 個問題，請修正後再上傳`, errors.slice(0, 30));
  if (rows.length === 0) throw new GroupError('檔案裡沒有團體資料');
  return rows;
}

const FIELD_LABEL: Record<keyof Omit<GroupInput, 'name'>, string> = { zip: '郵遞區號', city: '縣市', district: '地區', address: '地址' };

/**
 * 批次匯入團體（以團體名稱比對）：
 * - 資料相同 → 不動；有異動 → 更新並記錄更新日期；新團體 → 新增
 * - 表格沒有、系統啟用中 → 停用並記錄停用日期；因表格沒有而停用的再次出現 → 恢復啟用；後台手動停用的維持停用
 * dryRun = true 時只回傳預覽，不寫入資料庫。
 */
export async function importGroups(rows: GroupRow[], opts: { dryRun: boolean; actor?: string; fileName?: string }): Promise<GroupImportPreview> {
  await ensureDb();
  const db = await listGroups();
  const byName = new Map(db.map((g) => [g.name, g]));
  const inFile = new Set(rows.map((r) => r.name));
  const p: GroupImportPreview = { total: rows.length, unchanged: 0, warnings: [], created: [], updated: [], reactivated: [], deactivated: [], keptManualOff: [] };
  const stmts: { sql: string; args: (string | number)[] }[] = [];
  const usedIds = new Set(db.map((g) => g.id));

  for (const r of rows) {
    const cur = byName.get(r.name);
    if (!cur) {
      let id = groupId(r.name);
      for (let i = 2; usedIds.has(id); i++) id = `${groupId(r.name)}-${i}`;
      usedIds.add(id);
      p.created.push(r.name);
      stmts.push({ sql: 'INSERT INTO sia_groups (id, name, zip, city, district, address) VALUES (?,?,?,?,?,?)', args: [id, r.name, r.zip, r.city, r.district, r.address] });
      continue;
    }
    const fields = (Object.keys(FIELD_LABEL) as (keyof typeof FIELD_LABEL)[])
      .filter((k) => cur[k] !== r[k]).map((k) => `${FIELD_LABEL[k]}：${cur[k] || '（空白）'} → ${r[k] || '（空白）'}`);
    const revive = !cur.active && cur.deactivated_reason !== 'manual';
    if (!cur.active && cur.deactivated_reason === 'manual') p.keptManualOff.push(r.name);
    if (revive) p.reactivated.push(r.name);
    if (fields.length) p.updated.push({ name: r.name, fields });
    if (fields.length || revive) {
      stmts.push({
        sql: `UPDATE sia_groups SET zip = ?, city = ?, district = ?, address = ?, updated_at = datetime('now')${revive ? ", active = 1, deactivated_at = NULL, deactivated_reason = ''" : ''} WHERE id = ?`,
        args: [r.zip, r.city, r.district, r.address, cur.id],
      });
    } else p.unchanged++;
  }
  for (const g of db) {
    if (inFile.has(g.name) || !g.active) continue;
    p.deactivated.push({ name: g.name, branches: g.branches });
    stmts.push({ sql: `UPDATE sia_groups SET active = 0, deactivated_at = datetime('now'), deactivated_reason = 'master', updated_at = datetime('now') WHERE id = ?`, args: [g.id] });
  }
  const withBranches = p.deactivated.filter((d) => d.branches > 0);
  if (withBranches.length) p.warnings.push(`有 ${withBranches.length} 個要停用的團體仍有啟用中的分會（${withBranches.slice(0, 5).map((d) => d.name).join('、')}${withBranches.length > 5 ? '…' : ''}），分會資料不受影響`);

  if (!opts.dryRun && stmts.length) {
    await batch(stmts);
    await audit(opts.actor ?? 'admin', 'group.import', opts.fileName ?? '',
      `新增 ${p.created.length}、更新 ${p.updated.length}、恢復 ${p.reactivated.length}、停用 ${p.deactivated.length}`);
  }
  return p;
}
