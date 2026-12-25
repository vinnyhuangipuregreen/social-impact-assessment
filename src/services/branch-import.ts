import { all, batch } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';

/** 分會帳號檔欄位（同「分會帳號_20261224.xlsx」）（第一列標題，順序可不同） */
export const MASTER_COLUMNS = ['區域', '督導區代號', '隸屬督委會名稱', '隸屬團體名稱', '分會編號', '分會名稱', '分會信箱'] as const;
type Col = (typeof MASTER_COLUMNS)[number];

export interface MasterRow { row: number; area: string; regionCode: string; region: string; temple: string; code: string; name: string; email: string }
export interface ImportChange { code: string; name: string; fields: string[] }
export interface ImportPreview {
  total: number;
  created: { code: string; name: string; region: string }[];
  updated: ImportChange[];
  reactivated: { code: string; name: string }[];
  deactivated: { code: string; name: string; events: number; login: boolean }[];
  unchanged: number;
  regionsCreated: string[];
  keptManualOff: { code: string; name: string }[];
  warnings: string[];
}

export class ImportError extends Error {
  constructor(message: string, public details: string[] = []) { super(message); }
}

/** 儲存格值轉文字：處理超連結（信箱）、公式、RTF 文字 */
export const clean = (v: unknown): string => {
  if (v == null) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if (Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((t) => t.text).join('').trim();
    const t = 'text' in o ? clean(o.text) : '';
    if (t) return t;
    if ('result' in o) return clean(o.result);
    if (typeof o.hyperlink === 'string') return o.hyperlink.replace(/^mailto:/i, '').trim();
    return '';
  }
  return String(v).replace(/\u3000/g, ' ').trim();
};

/** 讀取上傳的 .xlsx，檢查格式並轉成主檔資料（分會編號去掉前綴 ACH0） */
export async function parseMasterXlsx(buf: ArrayBuffer): Promise<MasterRow[]> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch { throw new ImportError('無法讀取檔案，請上傳 Excel（.xlsx）格式的分會帳號檔'); }
  const ws = wb.worksheets[0];
  if (!ws) throw new ImportError('檔案裡沒有工作表');
  const head = new Map<Col, number>();
  ws.getRow(1).eachCell((c, i) => { const t = clean(c.value) as Col; if ((MASTER_COLUMNS as readonly string[]).includes(t)) head.set(t, i); });
  const missing = MASTER_COLUMNS.filter((c) => !head.has(c));
  if (missing.length) throw new ImportError(`第一列缺少欄位：${missing.join('、')}`, [`需要的欄位：${MASTER_COLUMNS.join('、')}`]);

  const rows: MasterRow[] = [];
  const errors: string[] = [];
  const seen = new Map<string, number>();
  ws.eachRow((r, n) => {
    if (n === 1) return;
    const g = (c: Col) => clean(r.getCell(head.get(c)!).value);
    const vals = MASTER_COLUMNS.map(g);
    if (vals.every((v) => !v)) return; // 空白列
    // 公式儲存格沒有計算結果（例如用非 Excel 的程式另存）時，不能當成空白，否則會清掉資料
    for (const c of MASTER_COLUMNS) {
      const v = r.getCell(head.get(c)!).value as unknown;
      if (v && typeof v === 'object' && 'formula' in (v as object) && (v as { result?: unknown }).result == null) {
        errors.push(`第 ${n} 列：「${c}」是公式但沒有計算結果，請用 Excel 開啟後重新存檔再上傳`);
      }
    }
    const raw = g('分會編號').toUpperCase().replace(/\s/g, '');
    const code = raw.replace(/^ACH0/, '');
    const row: MasterRow = { row: n, area: g('區域'), regionCode: g('督導區代號').toUpperCase(), region: g('隸屬督委會名稱'), temple: g('隸屬團體名稱'), code, name: g('分會名稱'), email: g('分會信箱') };
    if (!/^[A-Z]\d{3}$/.test(code)) errors.push(`第 ${n} 列：分會編號「${raw || '空白'}」格式不正確（應為 ACH0 加英文字母與 3 位數字，如 ACH0A101）`);
    if (!row.name) errors.push(`第 ${n} 列：分會名稱不可空白`);
    if (!row.region) errors.push(`第 ${n} 列：隸屬督委會名稱不可空白`);
    if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) errors.push(`第 ${n} 列：分會信箱格式不正確（${row.email}）`);
    if (seen.has(code)) errors.push(`第 ${n} 列：分會編號 ${raw} 與第 ${seen.get(code)} 列重複`);
    else seen.set(code, n);
    rows.push(row);
  });
  if (errors.length) throw new ImportError(`檔案有 ${errors.length} 個問題，請修正後再上傳`, errors.slice(0, 30));
  if (rows.length === 0) throw new ImportError('檔案裡沒有分會資料');
  return rows;
}

type DbBranch = { id: string; code: string; name: string; region_name: string; area: string; temple: string; email: string; active: number; deactivated_reason: string; events: number; has_pin: number };

/**
 * 批次匯入分會帳號：
 * - 已存在且內容相同 → 不動；內容有異動 → 更新並記錄更新日期
 * - 新分會 → 新增；主檔沒有的啟用中分會 → 停用並記錄停用日期
 * - 因主檔沒有而停用的分會再次出現 → 自動恢復啟用；後台手動停用的維持停用
 * - 已核發的登入驗證碼、聯絡人、活動一律保留
 * dryRun = true 時只回傳預覽，不寫入資料庫。
 */
export async function importBranchMaster(rows: MasterRow[], opts: { dryRun: boolean; actor?: string; fileName?: string }): Promise<ImportPreview> {
  await ensureDb();
  const regions = await all<{ id: string; code: string; name: string }>('SELECT id, code, name FROM sia_regions');
  const regionByName = new Map(regions.map((r) => [r.name, r]));
  const usedRegionCodes = new Set(regions.map((r) => r.code));
  const usedRegionIds = new Set(regions.map((r) => r.id));
  const db = await all<DbBranch>(
    `SELECT b.id, b.code, b.name, r.name AS region_name, b.area, b.temple, b.email, b.active, b.deactivated_reason,
            CASE WHEN b.pin_hash <> '' THEN 1 ELSE 0 END AS has_pin,
            (SELECT COUNT(*) FROM sia_events e WHERE e.branch_id = b.id) AS events
     FROM sia_branches b JOIN sia_regions r ON r.id = b.region_id`);
  const byCode = new Map(db.map((b) => [b.code, b]));

  const p: ImportPreview = { total: rows.length, created: [], updated: [], reactivated: [], deactivated: [], unchanged: 0, regionsCreated: [], keptManualOff: [], warnings: [] };
  const stmts: { sql: string; args: (string | number)[] }[] = [];

  // 督導區：名稱沒有的就新增（代號用主檔的 SZ 代號，重複時加序號）
  const regionCodeOf = new Map<string, string>();
  for (const r of rows) if (!regionCodeOf.has(r.region) && r.regionCode) regionCodeOf.set(r.region, r.regionCode);
  const regionId = (name: string): string => {
    const hit = regionByName.get(name);
    if (hit) return hit.id;
    let code = regionCodeOf.get(name) || 'SZ-NEW'; let k = 1;
    while (usedRegionCodes.has(code)) code = `${regionCodeOf.get(name) || 'SZ-NEW'}-${++k}`;
    let id = `RG-${code}`; k = 1;
    while (usedRegionIds.has(id)) id = `RG-${code}-${++k}`;
    usedRegionCodes.add(code); usedRegionIds.add(id);
    regionByName.set(name, { id, code, name });
    p.regionsCreated.push(name);
    stmts.push({ sql: 'INSERT INTO sia_regions (id, code, name) VALUES (?,?,?)', args: [id, code, name] });
    return id;
  };

  const inFile = new Set<string>();
  for (const r of rows) {
    inFile.add(r.code);
    const cur = byCode.get(r.code);
    const rid = regionId(r.region);
    if (!cur) {
      p.created.push({ code: r.code, name: r.name, region: r.region });
      stmts.push({
        sql: `INSERT INTO sia_branches (id, code, name, region_id, area, temple, email, active, created_at, updated_at) VALUES (?,?,?,?,?,?,?,1,datetime('now'),datetime('now'))`,
        args: [`BR-${r.code}`, r.code, r.name, rid, r.area, r.temple, r.email],
      });
      continue;
    }
    const fields: string[] = [];
    if (cur.name !== r.name) fields.push(`分會名稱：${cur.name} → ${r.name}`);
    if (cur.region_name !== r.region) fields.push(`督導區：${cur.region_name} → ${r.region}`);
    if ((cur.area ?? '') !== r.area) fields.push(`區域：${cur.area || '（空白）'} → ${r.area}`);
    if ((cur.temple ?? '') !== r.temple) fields.push(`隸屬團體：${cur.temple || '（空白）'} → ${r.temple}`);
    if ((cur.email ?? '') !== r.email) fields.push(`信箱：${cur.email || '（空白）'} → ${r.email}`);
    const reopen = Number(cur.active) === 0 && cur.deactivated_reason !== 'manual';
    if (Number(cur.active) === 0 && cur.deactivated_reason === 'manual') p.keptManualOff.push({ code: r.code, name: r.name });
    if (fields.length) p.updated.push({ code: r.code, name: r.name, fields });
    if (reopen) p.reactivated.push({ code: r.code, name: r.name });
    if (!fields.length && !reopen) { p.unchanged++; continue; }
    stmts.push({
      sql: `UPDATE sia_branches SET name = ?, region_id = ?, area = ?, temple = ?, email = ?, updated_at = datetime('now')
            ${reopen ? ", active = 1, deactivated_at = NULL, deactivated_reason = ''" : ''} WHERE id = ?`,
      args: [r.name, rid, r.area, r.temple, r.email, cur.id],
    });
  }
  for (const b of db) {
    if (inFile.has(b.code) || Number(b.active) !== 1) continue;
    p.deactivated.push({ code: b.code, name: b.name, events: Number(b.events), login: Number(b.has_pin) === 1 });
    stmts.push({ sql: `UPDATE sia_branches SET active = 0, deactivated_at = datetime('now'), deactivated_reason = 'import', updated_at = datetime('now') WHERE id = ?`, args: [b.id] });
  }

  const activeNow = db.filter((b) => Number(b.active) === 1).length;
  if (activeNow > 0 && p.deactivated.length > Math.max(20, activeNow * 0.2)) {
    p.warnings.push(`這次會停用 ${p.deactivated.length} 個分會（目前啟用 ${activeNow} 個），請確認上傳的是完整的分會帳號檔。`);
  }
  const withEvents = p.deactivated.filter((d) => d.events > 0 || d.login);
  if (withEvents.length) p.warnings.push(`將停用的分會中有 ${withEvents.length} 個已有活動或已開通登入，停用後無法再登入分會專區（資料與活動保留）。`);

  if (!opts.dryRun && stmts.length) {
    stmts.push({ sql: 'INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)', args: [opts.actor ?? 'admin', 'branch.import', opts.fileName ?? '分會帳號',
      `批次上傳 ${rows.length} 筆：新增 ${p.created.length}、更新 ${p.updated.length}、恢復啟用 ${p.reactivated.length}、停用 ${p.deactivated.length}、未異動 ${p.unchanged}；新增督導區 ${p.regionsCreated.length}`] });
    await batch(stmts);
  } else if (!opts.dryRun) {
    await audit(opts.actor ?? 'admin', 'branch.import', opts.fileName ?? '分會帳號', `批次上傳 ${rows.length} 筆：資料與系統一致，未異動`);
  }
  return p;
}
