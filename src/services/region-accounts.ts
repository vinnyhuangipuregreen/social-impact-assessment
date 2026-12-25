import { all, batch, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { hashPin, newPin, verifyPin } from '@/lib/security';
import { clean, ImportError } from './branch-import';

/** 督導區帳號：以督導區代號為帳號、需核發碼（登入功能之後開放） */
export interface RegionAccount {
  id: string; code: string; name: string; area: string; email: string; active: boolean; login_enabled: boolean;
  branches: number; updated_at: string | null; pin_issued_at: string | null; deactivated_at: string | null; deactivated_reason: string;
}

export async function listRegionAccounts(): Promise<RegionAccount[]> {
  await ensureDb();
  const rows = await all<Omit<RegionAccount, 'active' | 'login_enabled'> & { active: number; has_pin: number }>(
    `SELECT r.id, r.code, r.name, r.area, r.email, r.active, r.updated_at, r.pin_issued_at, r.deactivated_at, r.deactivated_reason,
            CASE WHEN r.pin_hash <> '' THEN 1 ELSE 0 END AS has_pin,
            (SELECT COUNT(*) FROM sia_branches b WHERE b.region_id = r.id AND b.active = 1) AS branches
     FROM sia_regions r WHERE r.code NOT LIKE 'OLD-%' AND r.code NOT LIKE 'TMP-%' AND r.code NOT LIKE 'HQ-%' ORDER BY r.code`);
  return rows.map(({ has_pin, ...r }) => ({ ...r, active: Number(r.active) === 1, login_enabled: Number(has_pin) === 1, branches: Number(r.branches) }));
}

export async function resetRegionPin(regionId: string): Promise<string> {
  const pin = newPin();
  await run(`UPDATE sia_regions SET pin_hash = ?, pin_issued_at = datetime('now') WHERE id = ?`, [hashPin(pin), regionId]);
  return pin;
}

export async function setRegionActive(regionId: string, active: boolean): Promise<void> {
  if (active) await run(`UPDATE sia_regions SET active = 1, deactivated_at = NULL, deactivated_reason = '', updated_at = datetime('now') WHERE id = ?`, [regionId]);
  else await run(`UPDATE sia_regions SET active = 0, deactivated_at = datetime('now'), deactivated_reason = 'manual', updated_at = datetime('now') WHERE id = ? AND active = 1`, [regionId]);
}

/** 督導區登入：督導區代號＋6 位數核發碼 */
export async function verifyRegionLogin(code: string, pin: string): Promise<{ ok: true; region: { id: string; code: string; name: string; area: string } } | { ok: false; reason: 'invalid' | 'not_enabled' }> {
  await ensureDb();
  const r = await one<{ id: string; code: string; name: string; area: string; active: number; pin_hash: string }>(
    'SELECT id, code, name, area, active, pin_hash FROM sia_regions WHERE UPPER(code) = ?', [code.trim().toUpperCase()]);
  if (!r || Number(r.active) !== 1) return { ok: false, reason: 'invalid' };
  if (!r.pin_hash) return { ok: false, reason: 'not_enabled' };
  return verifyPin(pin.trim(), r.pin_hash) ? { ok: true, region: { id: r.id, code: r.code, name: r.name, area: r.area } } : { ok: false, reason: 'invalid' };
}

export async function getRegion(regionId: string) {
  return one<{ id: string; code: string; name: string; email: string; active: number }>('SELECT id, code, name, email, active FROM sia_regions WHERE id = ?', [regionId]);
}

// ── 批次上傳督導區帳號（格式同「督導區帳號_20261224.xlsx」） ──
export const REGION_COLUMNS = ['區協會名稱', '督導區代號', '隸屬督委會名稱', '督導區信箱'] as const;
type Col = (typeof REGION_COLUMNS)[number];
export interface RegionRow { row: number; area: string; code: string; name: string; email: string }
export interface RegionImportPreview {
  total: number;
  created: { code: string; name: string }[];
  updated: { code: string; name: string; fields: string[] }[];
  reactivated: { code: string; name: string }[];
  deactivated: { code: string; name: string; branches: number; login: boolean }[];
  unchanged: number;
  keptManualOff: { code: string; name: string }[];
  warnings: string[];
}

export async function parseRegionXlsx(buf: ArrayBuffer): Promise<RegionRow[]> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch { throw new ImportError('無法讀取檔案，請上傳 Excel（.xlsx）格式的督導區帳號檔'); }
  const ws = wb.worksheets[0];
  if (!ws) throw new ImportError('檔案裡沒有工作表');
  const head = new Map<Col, number>();
  ws.getRow(1).eachCell((c, i) => { const t = clean(c.value) as Col; if ((REGION_COLUMNS as readonly string[]).includes(t)) head.set(t, i); });
  const missing = REGION_COLUMNS.filter((c) => !head.has(c));
  if (missing.length) throw new ImportError(`第一列缺少欄位：${missing.join('、')}`, [`需要的欄位：${REGION_COLUMNS.join('、')}`]);
  const rows: RegionRow[] = [];
  const errors: string[] = [];
  const seen = new Map<string, number>();
  ws.eachRow((r, n) => {
    if (n === 1) return;
    const g = (c: Col) => clean(r.getCell(head.get(c)!).value);
    if (REGION_COLUMNS.map(g).every((v) => !v)) return;
    for (const c of REGION_COLUMNS) {
      const v = r.getCell(head.get(c)!).value as unknown;
      if (v && typeof v === 'object' && 'formula' in (v as object) && (v as { result?: unknown }).result == null) {
        errors.push(`第 ${n} 列：「${c}」是公式但沒有計算結果，請用 Excel 開啟後重新存檔再上傳`);
      }
    }
    const code = g('督導區代號').toUpperCase().replace(/\s/g, '');
    const row: RegionRow = { row: n, area: g('區協會名稱'), code, name: g('隸屬督委會名稱'), email: g('督導區信箱') };
    if (!/^SZ\d{3}$/.test(code)) errors.push(`第 ${n} 列：督導區代號「${code || '空白'}」格式不正確（應為 SZ 加 3 位數字，如 SZ001）`);
    if (!row.name) errors.push(`第 ${n} 列：隸屬督委會名稱不可空白`);
    if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) errors.push(`第 ${n} 列：督導區信箱格式不正確（${row.email}）`);
    if (seen.has(code)) errors.push(`第 ${n} 列：督導區代號 ${code} 與第 ${seen.get(code)} 列重複`);
    else seen.set(code, n);
    rows.push(row);
  });
  if (errors.length) throw new ImportError(`檔案有 ${errors.length} 個問題，請修正後再上傳`, errors.slice(0, 30));
  if (rows.length === 0) throw new ImportError('檔案裡沒有督導區資料');
  return rows;
}

/**
 * 批次匯入督導區帳號：新增、更新（區協會名稱、隸屬督委會名稱、督導區信箱）、主檔沒有的停用、因上傳而停用的再出現時恢復。
 * 已核發的核發碼與轄下分會一律保留。dryRun = true 時只回傳預覽。
 */
export async function importRegionMaster(rows: RegionRow[], opts: { dryRun: boolean; actor?: string; fileName?: string }): Promise<RegionImportPreview> {
  await ensureDb();
  const db = await all<{ id: string; code: string; name: string; area: string; email: string; active: number; deactivated_reason: string; has_pin: number; branches: number }>(
    `SELECT r.id, r.code, r.name, r.area, r.email, r.active, r.deactivated_reason, CASE WHEN r.pin_hash <> '' THEN 1 ELSE 0 END AS has_pin,
            (SELECT COUNT(*) FROM sia_branches b WHERE b.region_id = r.id AND b.active = 1) AS branches
     FROM sia_regions r WHERE r.code NOT LIKE 'OLD-%' AND r.code NOT LIKE 'TMP-%' AND r.code NOT LIKE 'HQ-%'`);
  const byCode = new Map(db.map((r) => [r.code, r]));
  const usedIds = new Set((await all<{ id: string }>('SELECT id FROM sia_regions')).map((r) => r.id));
  const p: RegionImportPreview = { total: rows.length, created: [], updated: [], reactivated: [], deactivated: [], unchanged: 0, keptManualOff: [], warnings: [] };
  const stmts: { sql: string; args: (string | number)[] }[] = [];
  const inFile = new Set<string>();
  for (const r of rows) {
    inFile.add(r.code);
    const cur = byCode.get(r.code);
    if (!cur) {
      let id = `RG-${r.code}`; let k = 1;
      while (usedIds.has(id)) id = `RG-${r.code}-${++k}`;
      usedIds.add(id);
      p.created.push({ code: r.code, name: r.name });
      stmts.push({ sql: `INSERT INTO sia_regions (id, code, name, area, email, active, updated_at) VALUES (?,?,?,?,?,1,datetime('now'))`, args: [id, r.code, r.name, r.area, r.email] });
      continue;
    }
    const fields: string[] = [];
    if (cur.name !== r.name) fields.push(`隸屬督委會名稱：${cur.name} → ${r.name}`);
    if ((cur.area ?? '') !== r.area) fields.push(`區協會名稱：${cur.area || '（空白）'} → ${r.area}`);
    if ((cur.email ?? '') !== r.email) fields.push(`督導區信箱：${cur.email || '（空白）'} → ${r.email}`);
    const reopen = Number(cur.active) === 0 && cur.deactivated_reason !== 'manual';
    if (Number(cur.active) === 0 && cur.deactivated_reason === 'manual') p.keptManualOff.push({ code: r.code, name: r.name });
    if (fields.length) p.updated.push({ code: r.code, name: r.name, fields });
    if (reopen) p.reactivated.push({ code: r.code, name: r.name });
    if (!fields.length && !reopen) { p.unchanged++; continue; }
    stmts.push({
      sql: `UPDATE sia_regions SET name = ?, area = ?, email = ?, updated_at = datetime('now')${reopen ? ", active = 1, deactivated_at = NULL, deactivated_reason = ''" : ''} WHERE id = ?`,
      args: [r.name, r.area, r.email, cur.id],
    });
  }
  for (const r of db) {
    if (inFile.has(r.code) || Number(r.active) !== 1) continue;
    p.deactivated.push({ code: r.code, name: r.name, branches: Number(r.branches), login: Number(r.has_pin) === 1 });
    stmts.push({ sql: `UPDATE sia_regions SET active = 0, deactivated_at = datetime('now'), deactivated_reason = 'import', updated_at = datetime('now') WHERE id = ?`, args: [r.id] });
  }
  const activeNow = db.filter((r) => Number(r.active) === 1).length;
  if (activeNow > 0 && p.deactivated.length > Math.max(10, activeNow * 0.2)) p.warnings.push(`這次會停用 ${p.deactivated.length} 個督導區（目前啟用 ${activeNow} 個），請確認上傳的是完整的督導區帳號檔。`);
  const withBranches = p.deactivated.filter((d) => d.branches > 0);
  if (withBranches.length) p.warnings.push(`將停用的督導區中有 ${withBranches.length} 個仍有轄下分會；停用只影響督導區帳號，分會資料不受影響。`);
  if (!opts.dryRun && stmts.length) {
    stmts.push({ sql: 'INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)', args: [opts.actor ?? 'admin', 'region.import', opts.fileName ?? '督導區帳號',
      `批次上傳 ${rows.length} 筆：新增 ${p.created.length}、更新 ${p.updated.length}、恢復啟用 ${p.reactivated.length}、停用 ${p.deactivated.length}、未異動 ${p.unchanged}`] });
    await batch(stmts);
  } else if (!opts.dryRun) {
    await audit(opts.actor ?? 'admin', 'region.import', opts.fileName ?? '督導區帳號', `批次上傳 ${rows.length} 筆：資料與系統一致，未異動`);
  }
  return p;
}
