import { all, batch, getDb, one, run } from '@/adapters/db';
import { ORG_ROWS, orgRegions } from '@/lib/org';
import { SCHEMA_VERSION } from '@/lib/schema';
import { hashPin } from '@/lib/security';
import { EVENT_ID_RE, taipeiDayOf } from '@/lib/event-id';

const V3_BRANCH_COLUMNS: [string, string][] = [
  ['verify_status', "TEXT NOT NULL DEFAULT '原有資料'"],
  ['discrepancy', "TEXT NOT NULL DEFAULT ''"],
  ['alt_name', "TEXT NOT NULL DEFAULT ''"],
  ['basis', "TEXT NOT NULL DEFAULT ''"],
  ['source_url', "TEXT NOT NULL DEFAULT ''"],
  ['ref_urls', "TEXT NOT NULL DEFAULT '[]'"],
  ['note', "TEXT NOT NULL DEFAULT ''"],
  ['updated_at', "TEXT NOT NULL DEFAULT ''"],
];

/** v2 示範資料對照（只處理系統自動產生的示範活動，不動任何使用者建立的資料） */
const LEGACY_DEMO_MAP: Record<string, { to: string; pin: string }> = {
  'BR-TP001': { to: 'A101', pin: '260001' }, 'BR-TP003': { to: 'A108', pin: '260002' },
  'BR-TC001': { to: 'F111', pin: '260003' }, 'BR-CH001': { to: 'G111', pin: '260004' },
  'BR-HL001': { to: 'O101', pin: '260005' }, 'BR-HL002': { to: 'O110', pin: '260006' },
};
const SEED_EVENT_IDS = ['EV-PREP01', 'EV-LIVE01', 'EV-3MON01', 'EV-DONE01', 'EV-DONE02', 'EV-DONE03'];

/**
 * 非破壞性升級到 v3：
 * 1. sia_branches 新增組織欄位（已存在則略過）
 * 2. 依 organization.csv 新增／更新督導區與分會（以分會代碼為鍵，保留驗證碼與聯絡人）
 * 3. 不在組織主檔中的舊分會改為「停用」，資料與歷史活動全部保留
 */
export async function upgradeSchema(): Promise<void> {
  const row = await one<{ value: string }>("SELECT value FROM sia_settings WHERE key = 'schema_version'");
  const ver = Number(row?.value ?? 0);
  if (ver >= SCHEMA_VERSION) return;
  if (ver < 3) await upgradeToV3();
  if (ver < 4) await upgradeToV4();
  if (ver < 5) await upgradeToV5();
  if (ver < 6) await upgradeToV6();
  if (ver < 7) await upgradeToV7();
  if (ver < 8) await upgradeToV8();
  if (ver < 9) await upgradeToV9();
  if (ver < 10) await upgradeToV10();
  if (ver < 11) await upgradeToV11();
  if (ver < 12) await upgradeToV12();
  if (ver < 13) await upgradeToV13();
  if (ver < 14) await upgradeToV14();
  if (ver < 15) await upgradeToV15();
  if (ver < 16) await upgradeToV16();
  if (ver < 17) await upgradeToV17();
  if (ver < 18) await upgradeToV18();
  if (ver < 19) await upgradeToV19();
  if (ver < 20) await upgradeToV20();
  if (ver < 21) await upgradeToV21();
  if (ver < 22) await upgradeToV22();
  if (ver < 23) await upgradeToV23();
  if (ver < 24) await upgradeToV24();
  if (ver < 25) await upgradeToV25();
  if (ver < 26) await upgradeToV26();
  if (ver < 27) await upgradeToV27();
  await run(`INSERT INTO sia_settings (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [String(SCHEMA_VERSION)]);
}

/** v4：活動新增「縣市／地區／活動內容」欄位（只新增欄位，既有資料全部保留） */
const V4_EVENT_COLUMNS: [string, string][] = [
  ['city', "TEXT NOT NULL DEFAULT ''"],
  ['district', "TEXT NOT NULL DEFAULT ''"],
  ['description', "TEXT NOT NULL DEFAULT ''"],
];
const SEED_EVENT_GEO: Record<string, [string, string]> = {
  'EV-PREP01': ['花蓮縣', '花蓮市'], 'EV-LIVE01': ['臺中市', '北屯區'], 'EV-3MON01': ['臺北市', '士林區'],
  'EV-DONE01': ['花蓮縣', '新城鄉'], 'EV-DONE02': ['臺北市', '信義區'], 'EV-DONE03': ['彰化縣', '鹿港鎮'],
};

async function upgradeToV4(): Promise<void> {
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_events)')).map((c) => c.name));
  for (const [name, def] of V4_EVENT_COLUMNS) {
    if (!cols.has(name)) await getDb().execute(`ALTER TABLE sia_events ADD COLUMN ${name} ${def}`);
  }
  await getDb().execute('CREATE INDEX IF NOT EXISTS sia_idx_events_geo ON sia_events(city, district)');
  for (const [id, [city, district]] of Object.entries(SEED_EVENT_GEO)) {
    await run("UPDATE sia_events SET city = ?, district = ? WHERE id = ? AND city = ''", [city, district, id]);
  }
  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v4', 'sia_events', '活動新增縣市、地區、活動內容欄位']);
}

/** v5：問卷週期改為「版本化」——每場活動記住自己套用的週期版本，並保留異動歷程 */
async function upgradeToV5(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_lifecycle_history (
    version INTEGER PRIMARY KEY, config_json TEXT NOT NULL, locked INTEGER NOT NULL DEFAULT 1,
    actor TEXT NOT NULL DEFAULT 'admin', summary TEXT NOT NULL DEFAULT '', applied_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_lifecycle_events (
    version INTEGER NOT NULL, event_id TEXT NOT NULL REFERENCES sia_events(id),
    prev_version INTEGER NOT NULL DEFAULT 0, phase_before TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (version, event_id))`);
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_events)')).map((c) => c.name));
  if (!cols.has('lifecycle_version')) await db.execute('ALTER TABLE sia_events ADD COLUMN lifecycle_version INTEGER NOT NULL DEFAULT 0');
  // 先前已在後台儲存過的週期設定 → 轉為第 1 版，並套用到全部活動（與舊版「全站共用」的行為一致）
  const old = await one<{ value_json: string; updated_at: string }>("SELECT value_json, updated_at FROM sia_parameters WHERE key = 'lifecycle'");
  const has = await one<{ n: number }>('SELECT COUNT(*) AS n FROM sia_lifecycle_history');
  if (old && Number(has?.n ?? 0) === 0) {
    const n = await one<{ n: number }>('SELECT COUNT(*) AS n FROM sia_events');
    await run(`INSERT INTO sia_lifecycle_history (version, config_json, locked, actor, summary, applied_count, created_at)
               VALUES (1, ?, 1, 'system', '升級前已儲存的設定', ?, ?)`, [old.value_json, Number(n?.n ?? 0), old.updated_at]);
    await run(`INSERT OR IGNORE INTO sia_lifecycle_events (version, event_id, prev_version, phase_before) SELECT 1, id, 0, '' FROM sia_events`);
    await run('UPDATE sia_events SET lifecycle_version = 1');
  }
  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v5', 'sia_lifecycle_history', '問卷週期改為版本化，新增異動歷程']);
}

/** v6：刪除活動前先封存完整資料（活動、填答、推播），可追溯與復原 */
async function upgradeToV6(): Promise<void> {
  await getDb().execute(`CREATE TABLE IF NOT EXISTS sia_event_archive (
    id TEXT PRIMARY KEY, event_id TEXT NOT NULL, event_name TEXT NOT NULL, branch_code TEXT NOT NULL DEFAULT '',
    payload_json TEXT NOT NULL, responses INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT '',
    deleted_by TEXT NOT NULL DEFAULT 'admin', deleted_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v6', 'sia_event_archive', '新增活動刪除封存表']);
}

/** v7：推播記錄發送次數（已發送／失敗的舊資料視為發送過 1 次） */
async function upgradeToV7(): Promise<void> {
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_notifications)')).map((c) => c.name));
  if (!cols.has('send_count')) {
    await getDb().execute('ALTER TABLE sia_notifications ADD COLUMN send_count INTEGER NOT NULL DEFAULT 0');
    await run("UPDATE sia_notifications SET send_count = 1 WHERE status IN ('sent','failed')");
  }
  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v7', 'sia_notifications', '推播新增發送次數欄位']);
}

/**
 * v8：活動代碼改為「建立日期-當日序號」（例 20261222-0001）
 * 舊代碼保留在 legacy_id，已發出的 QR Code／LINE 連結仍可使用（自動轉到新代碼）
 * 以「新增新列 → 子表改指向 → 刪除舊列」方式搬移，不需關閉外鍵檢查
 */
export async function upgradeToV8(): Promise<void> {
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_events)')).map((c) => c.name));
  if (!cols.has('legacy_id')) await getDb().execute('ALTER TABLE sia_events ADD COLUMN legacy_id TEXT');
  const events = await all<{ id: string; created_at: string }>('SELECT id, created_at FROM sia_events ORDER BY created_at, id');
  const seq = new Map<string, number>();
  const colList = (await all<{ name: string }>('PRAGMA table_info(sia_events)')).map((c) => c.name).filter((c) => c !== 'id' && c !== 'legacy_id');
  let moved = 0;
  for (const e of events) {
    if (EVENT_ID_RE.test(e.id)) {
      const k = e.id.slice(0, 8);
      seq.set(k, Math.max(seq.get(k) ?? 0, Number(e.id.slice(9))));
      continue;
    }
    const day = taipeiDayOf(e.created_at).replace(/-/g, '');
    const n = (seq.get(day) ?? 0) + 1;
    seq.set(day, n);
    const nid = `${day}-${String(n).padStart(4, '0')}`;
    await run(`INSERT INTO sia_events (id, legacy_id, ${colList.join(', ')}) SELECT ?, id, ${colList.join(', ')} FROM sia_events WHERE id = ?`, [nid, e.id]);
    for (const t of ['sia_responses', 'sia_notifications', 'sia_lifecycle_events']) {
      await run(`UPDATE ${t} SET event_id = ? WHERE event_id = ?`, [nid, e.id]);
    }
    await run('DELETE FROM sia_events WHERE id = ?', [e.id]);
    moved++;
  }
  await getDb().execute('CREATE UNIQUE INDEX IF NOT EXISTS sia_idx_events_legacy ON sia_events(legacy_id) WHERE legacy_id IS NOT NULL');
  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v8', 'sia_events', `活動代碼改為 YYYYMMDD-0001 格式，轉換 ${moved} 場活動（舊代碼仍可使用）`]);
}

/** v9：封存區可復原活動，記錄復原時間、操作者與復原後的活動代碼 */
async function upgradeToV9(): Promise<void> {
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_event_archive)')).map((c) => c.name));
  for (const c of ['restored_at', 'restored_by', 'restored_event_id']) {
    if (!cols.has(c)) await getDb().execute(`ALTER TABLE sia_event_archive ADD COLUMN ${c} TEXT`);
  }
  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v9', 'sia_event_archive', '封存區新增復原紀錄欄位']);
}

/**
 * v10：問卷模板改為「活動類型 × 問卷週期 × 身分角色」共 24 份；
 * 3 個活動類型各自組成完整問卷。舊模板停用（既有活動的問卷快照不受影響）
 */
export async function upgradeToV10(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_question_sets (
    id TEXT PRIMARY KEY, event_type TEXT NOT NULL, stage TEXT NOT NULL, role TEXT NOT NULL,
    name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', questions_json TEXT NOT NULL,
    updated_by TEXT NOT NULL DEFAULT 'system', updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_type, stage, role))`);
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_templates)')).map((c) => c.name));
  if (!cols.has('event_type')) await db.execute('ALTER TABLE sia_templates ADD COLUMN event_type TEXT');
  const { seedQuestionSets } = await import('./question-sets');
  const n = await seedQuestionSets();
  await run("UPDATE sia_templates SET active = 0 WHERE event_type IS NULL");
  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v10', 'sia_question_sets', `建立 ${n} 份問卷模板（3 活動類型 × 4 週期 × 2 身分），舊模板改為停用`]);
}

async function upgradeToV3(): Promise<void> {

  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_branches)')).map((c) => c.name));
  for (const [name, def] of V3_BRANCH_COLUMNS) {
    if (!cols.has(name)) await getDb().execute(`ALTER TABLE sia_branches ADD COLUMN ${name} ${def}`);
  }

  const result = await syncOrganization(ORG_ROWS);

  // 舊版示範分會：停用（不刪除）
  const legacy = await all<{ id: string }>(`SELECT id FROM sia_branches WHERE code NOT IN (${ORG_ROWS.map(() => '?').join(',')})`, ORG_ROWS.map((o) => o.code));
  for (const b of legacy) await run(`UPDATE sia_branches SET active = 0, note = CASE WHEN note = '' THEN '不在正式組織主檔中，已停用' ELSE note END WHERE id = ?`, [b.id]);

  // 示範活動改掛到正式分會，並為對應示範分會開通登入
  for (const [legacyId, m] of Object.entries(LEGACY_DEMO_MAP)) {
    const target = await one<{ id: string; pin_hash: string }>('SELECT id, pin_hash FROM sia_branches WHERE code = ?', [m.to]);
    if (!target) continue;
    await run(`UPDATE sia_events SET branch_id = ? WHERE branch_id = ? AND id IN (${SEED_EVENT_IDS.map(() => '?').join(',')})`, [target.id, legacyId, ...SEED_EVENT_IDS]);
    if (!target.pin_hash) await run('UPDATE sia_branches SET pin_hash = ? WHERE id = ?', [hashPin(m.pin), target.id]);
  }

  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v3', 'organization', `匯入督導區 ${result.regionsCreated} 個、分會新增 ${result.created}／更新 ${result.updated}；停用舊分會 ${legacy.length} 個`]);
}

export interface SyncResult { regionsCreated: number; created: number; updated: number }

/** 以分會代碼為鍵，同步組織主檔（新增或更新，不刪除） */
export async function syncOrganization(rows: typeof ORG_ROWS): Promise<SyncResult> {
  const existingRegions = new Map((await all<{ id: string; name: string }>('SELECT id, name FROM sia_regions')).map((r) => [r.name, r.id]));
  const usedCodes = new Set((await all<{ code: string }>('SELECT code FROM sia_regions')).map((r) => r.code));
  let regionsCreated = 0;
  let n = usedCodes.size;
  for (const r of orgRegions(rows)) {
    if (existingRegions.has(r.name)) continue;
    let code = r.code;
    while (usedCodes.has(code)) code = `R${String(++n).padStart(2, '0')}`;
    usedCodes.add(code);
    const id = `RG-${code}`;
    await run('INSERT INTO sia_regions (id, code, name) VALUES (?,?,?)', [id, code, r.name]);
    existingRegions.set(r.name, id);
    regionsCreated++;
  }
  const existing = new Set((await all<{ code: string }>('SELECT code FROM sia_branches')).map((b) => b.code));
  let created = 0, updated = 0;
  const stmts = rows.map((o) => {
    if (existing.has(o.code)) updated++; else created++;
    return {
      sql: `INSERT INTO sia_branches (id, code, name, region_id, pin_hash, verify_status, discrepancy, alt_name, basis, source_url, ref_urls, updated_at)
            VALUES (?,?,?,?,'',?,?,?,?,?,?,datetime('now'))
            ON CONFLICT(code) DO UPDATE SET name = excluded.name, region_id = excluded.region_id, verify_status = excluded.verify_status,
              discrepancy = excluded.discrepancy, alt_name = excluded.alt_name, basis = excluded.basis, source_url = excluded.source_url,
              ref_urls = excluded.ref_urls, updated_at = excluded.updated_at`,
      args: [`BR-${o.code}`, o.code, o.name, existingRegions.get(o.region)!, o.status || '原有資料', o.discrepancy, o.altName, o.basis, o.source, JSON.stringify(o.refs)],
    };
  });
  const CHUNK = 200;
  for (let i = 0; i < stmts.length; i += CHUNK) await getDb().batch(stmts.slice(i, i + CHUNK), 'write');
  return { regionsCreated, created, updated };
}

/**
 * v11（一次性資料整理）：只保留 A229 般若分會的登入帳號與聯絡人。
 * 其他已開通登入或有聯絡人的分會：清空現任聯絡人與手機、撤銷登入驗證碼（改為未開通）。
 * 歷任紀錄標記結束時間保留稽核軌跡；分會本身、活動與問卷資料不受影響。
 */
export async function upgradeToV11(): Promise<void> {
  const KEEP = 'A229';
  const where = `code <> ? AND (pin_hash <> '' OR contact_name <> '' OR contact_phone_masked <> '')`;
  await batch([
    { sql: `UPDATE sia_branch_contacts SET ended_at = datetime('now')
            WHERE ended_at IS NULL AND branch_id IN (SELECT id FROM sia_branches WHERE ${where})`, args: [KEEP] },
    { sql: `UPDATE sia_branches SET contact_name = '', contact_phone_masked = '', contact_phone_hash = '', pin_hash = '' WHERE ${where}`, args: [KEEP] },
  ]);
}

/**
 * v12：刪除舊版問卷模板（event_type 為空的 sia_templates）。
 * 仍引用舊模板的活動改掛到所屬活動類型的模板（活動自己的問卷快照不變，已填答資料不受影響）。
 */
export async function upgradeToV12(): Promise<void> {
  const { EVENT_TYPE_LIST, typeByKey, typeByLabel } = await import('@/lib/event-types');
  const legacy = await all<{ id: string }>('SELECT id FROM sia_templates WHERE event_type IS NULL');
  if (legacy.length === 0) return;
  const ids = legacy.map((t) => t.id);
  const ph = ids.map(() => '?').join(',');
  const events = await all<{ id: string; type: string }>(`SELECT id, type FROM sia_events WHERE template_id IN (${ph})`, ids);
  const stmts: { sql: string; args: (string | number)[] }[] = [];
  for (const e of events) {
    const t = typeByLabel(e.type) ?? typeByKey(e.type) ?? EVENT_TYPE_LIST[0];
    stmts.push({ sql: 'UPDATE sia_events SET template_id = ? WHERE id = ?', args: [t.templateId, e.id] });
  }
  stmts.push({ sql: `DELETE FROM sia_templates WHERE id IN (${ph})`, args: ids });
  stmts.push({ sql: 'INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    args: ['system', 'migrate.v12', 'sia_templates', `刪除舊版問卷模板 ${ids.length} 份；${events.length} 場活動改掛活動類型模板`] });
  await batch(stmts);
}

/**
 * v13：以「分會總表_20261224.xlsx」為分會主檔（src/data/branch-master.json）。
 * - 分會新增欄位：區域、隸屬團體名稱、分會信箱；分會代碼去掉前綴 ACH0（主檔已處理）。
 * - 以分會代碼為鍵更新名稱與督導區；保留原分會 id、登入驗證碼、活動與停用狀態。
 * - 督導區以「隸屬督委會名稱」為準，代號改為主檔的 SZ 代號；已無分會的舊督導區刪除。
 * - 主檔沒有的分會改為停用（資料保留，歷史活動不受影響）。
 */
export async function upgradeToV13(): Promise<void> {
  const master = (await import('@/data/branch-master.json')).default as {
    regions: { code: string; name: string }[];
    branches: { area: string; region: string; temple: string; code: string; name: string; email: string }[];
  };
  const db = getDb();
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_branches)')).map((c) => c.name));
  for (const c of ['area', 'temple', 'email']) {
    if (!cols.has(c)) await db.execute(`ALTER TABLE sia_branches ADD COLUMN ${c} TEXT NOT NULL DEFAULT ''`);
  }

  // 督導區：先把現有代號換成暫時值，避免與新的 SZ 代號衝突
  const oldRegions = await all<{ id: string; name: string }>('SELECT id, name FROM sia_regions');
  const byName = new Map(oldRegions.map((r) => [r.name, r.id]));
  const ids = new Set(oldRegions.map((r) => r.id));
  const stmts: { sql: string; args: (string | number)[] }[] = oldRegions.map((r) => ({ sql: 'UPDATE sia_regions SET code = ? WHERE id = ?', args: [`TMP-${r.id}`, r.id] }));
  let regionsCreated = 0;
  for (const r of master.regions) {
    const id = byName.get(r.name);
    if (id) { stmts.push({ sql: 'UPDATE sia_regions SET code = ? WHERE id = ?', args: [r.code, id] }); continue; }
    let nid = `RG-${r.code}`; let k = 1;
    while (ids.has(nid)) nid = `RG-${r.code}-${++k}`;
    ids.add(nid); byName.set(r.name, nid); regionsCreated++;
    stmts.push({ sql: 'INSERT INTO sia_regions (id, code, name) VALUES (?,?,?)', args: [nid, r.code, r.name] });
  }

  // 分會：以代碼為鍵新增或更新
  const existing = new Set((await all<{ code: string }>('SELECT code FROM sia_branches')).map((b) => b.code));
  let created = 0, updated = 0;
  for (const b of master.branches) {
    if (existing.has(b.code)) updated++; else created++;
    stmts.push({
      sql: `INSERT INTO sia_branches (id, code, name, region_id, area, temple, email, updated_at) VALUES (?,?,?,?,?,?,?,datetime('now'))
            ON CONFLICT(code) DO UPDATE SET name = excluded.name, region_id = excluded.region_id, area = excluded.area,
              temple = excluded.temple, email = excluded.email, updated_at = excluded.updated_at`,
      args: [`BR-${b.code}`, b.code, b.name, byName.get(b.region)!, b.area, b.temple, b.email],
    });
  }
  const keep = master.branches.map((b) => b.code);
  const ph = keep.map(() => '?').join(',');
  stmts.push({ sql: `UPDATE sia_branches SET active = 0, updated_at = datetime('now') WHERE active = 1 AND code NOT IN (${ph})`, args: keep });
  // 已沒有任何分會的舊督導區刪除；仍掛著停用分會的舊督導區保留並給一個舊代號
  stmts.push({ sql: `DELETE FROM sia_regions WHERE code LIKE 'TMP-%' AND id NOT IN (SELECT region_id FROM sia_branches)`, args: [] });
  stmts.push({ sql: `UPDATE sia_regions SET code = 'OLD-' || substr(id, 4) WHERE code LIKE 'TMP-%'`, args: [] });
  await batch(stmts);
  const off = Number((await one<{ c: number }>(`SELECT COUNT(*) AS c FROM sia_branches WHERE active = 0 AND code NOT IN (${ph})`, keep))?.c ?? 0);
  await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    ['system', 'migrate.v13', 'organization', `分會總表_20261224：督導區 ${master.regions.length} 個（新增 ${regionsCreated}）、分會新增 ${created}／更新 ${updated}；主檔外停用 ${off} 個`]);
}

/**
 * v14：分會新增「停用日期」與停用原因（import＝批次上傳時主檔沒有、manual＝後台手動停用）。
 * 目前已停用的分會，停用日期以最後更新時間補上。
 */
export async function upgradeToV14(): Promise<void> {
  const db = getDb();
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_branches)')).map((c) => c.name));
  if (!cols.has('deactivated_at')) await db.execute('ALTER TABLE sia_branches ADD COLUMN deactivated_at TEXT');
  if (!cols.has('deactivated_reason')) await db.execute("ALTER TABLE sia_branches ADD COLUMN deactivated_reason TEXT NOT NULL DEFAULT ''");
  await run(`UPDATE sia_branches SET deactivated_at = updated_at, deactivated_reason = 'import' WHERE active = 0 AND deactivated_at IS NULL`);
}

/** v15：分會新增「核發日期」（最近一次核發／重設登入驗證碼的時間），由稽核紀錄回填既有資料 */
export async function upgradeToV15(): Promise<void> {
  const cols = new Set((await all<{ name: string }>('PRAGMA table_info(sia_branches)')).map((c) => c.name));
  if (!cols.has('pin_issued_at')) await getDb().execute('ALTER TABLE sia_branches ADD COLUMN pin_issued_at TEXT');
  await run(`UPDATE sia_branches SET pin_issued_at = (
               SELECT MAX(a.created_at) FROM sia_audit_logs a WHERE a.action = 'branch.reset_pin' AND a.target = sia_branches.id)
             WHERE pin_hash <> '' AND pin_issued_at IS NULL`);
}

/** v16：批次發送核發碼的歷程（第一層：批次；第二層：每個分會的發送明細，保留當時的分會資料快照） */
export async function upgradeToV16(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_pin_batches (
    id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT (datetime('now')), actor TEXT NOT NULL DEFAULT 'admin',
    total INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0,
    test_mode INTEGER NOT NULL DEFAULT 1, recipient TEXT NOT NULL DEFAULT '', reset_enabled INTEGER NOT NULL DEFAULT 0,
    finished_at TEXT)`);
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_pin_batch_items (
    id TEXT PRIMARY KEY, batch_id TEXT NOT NULL, branch_id TEXT NOT NULL,
    area TEXT NOT NULL DEFAULT '', region_name TEXT NOT NULL DEFAULT '', temple TEXT NOT NULL DEFAULT '',
    code TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT '核發',
    status TEXT NOT NULL DEFAULT 'pending', sent_to TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '', sent_at TEXT)`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_sia_pin_batch_items_batch ON sia_pin_batch_items(batch_id)');
}

/** v17：問卷尚未開放卻被手動提早發送的推播，恢復成「待發送」，讓它在開放當天自動發送 */
export async function upgradeToV17(): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();
  const rs = await db.execute({ sql: `UPDATE sia_notifications SET status = 'pending', error = NULL
    WHERE scheduled_at > ? AND (status IN ('sent','failed') OR (status = 'skipped' AND COALESCE(error,'') <> '已填答'))`, args: [now] });
  if (rs.rowsAffected) {
    await db.execute({ sql: `INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES ('system','notify.restore_premature','sia_notifications',?)`,
      args: [`恢復 ${rs.rowsAffected} 筆提早發送的推播為待發送`] });
  }
}

/**
 * v18：督導區帳號（以督導區代號登入、需核發碼）。sia_regions 加上區協會名稱、督導區信箱、核發碼與啟用狀態，
 * 並依「督導區帳號_20261224.xlsx」帶入；批次發送核發碼歷程加上種類（分會／督導區）。
 */
export async function upgradeToV18(): Promise<void> {
  const db = getDb();
  const cols = new Set((await db.execute('PRAGMA table_info(sia_regions)')).rows.map((r) => String((r as unknown as { name: string }).name)));
  const add = async (name: string, ddl: string) => { if (!cols.has(name)) await db.execute(`ALTER TABLE sia_regions ADD COLUMN ${ddl}`); };
  await add('area', "area TEXT NOT NULL DEFAULT ''");
  await add('email', "email TEXT NOT NULL DEFAULT ''");
  await add('pin_hash', "pin_hash TEXT NOT NULL DEFAULT ''");
  await add('pin_issued_at', 'pin_issued_at TEXT');
  await add('active', 'active INTEGER NOT NULL DEFAULT 1');
  await add('updated_at', 'updated_at TEXT');
  await add('deactivated_at', 'deactivated_at TEXT');
  await add('deactivated_reason', "deactivated_reason TEXT NOT NULL DEFAULT ''");
  const bcols = new Set((await db.execute('PRAGMA table_info(sia_pin_batches)')).rows.map((r) => String((r as unknown as { name: string }).name)));
  if (!bcols.has('kind')) await db.execute("ALTER TABLE sia_pin_batches ADD COLUMN kind TEXT NOT NULL DEFAULT 'branch'");

  const { default: master } = await import('@/data/region-master.json');
  const list = (master as { regions: { area: string; code: string; name: string; email: string }[] }).regions;
  const codes = new Set(list.map((r) => r.code));
  for (const r of list) {
    const ex = await db.execute({ sql: 'SELECT id FROM sia_regions WHERE code = ?', args: [r.code] });
    if (ex.rows.length) {
      await db.execute({ sql: `UPDATE sia_regions SET area = ?, name = ?, email = ?, updated_at = COALESCE(updated_at, datetime('now')) WHERE code = ?`, args: [r.area, r.name, r.email, r.code] });
    } else {
      await db.execute({ sql: `INSERT INTO sia_regions (id, code, name, area, email, updated_at) VALUES (?,?,?,?,?, datetime('now'))`, args: [`RG-${r.code}`, r.code, r.name, r.area, r.email] });
    }
  }
  // 主檔外的舊督導區（例如 OLD-、TMP- 代號）停用，不出現在督導區帳號清單
  const all = (await db.execute('SELECT id, code FROM sia_regions')).rows as unknown as { id: string; code: string }[];
  for (const r of all) {
    if (!codes.has(r.code)) await db.execute({ sql: `UPDATE sia_regions SET active = 0, deactivated_at = COALESCE(deactivated_at, datetime('now')), deactivated_reason = 'import' WHERE id = ? AND active = 1`, args: [r.id] });
  }
  await db.execute({ sql: `INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES ('system','migrate.v18','sia_regions',?)`, args: [`督導區帳號_20261224：${list.length} 個督導區帶入區協會名稱與督導區信箱`] });
}

/**
 * v19：督導區活動與團報。sia_events 加上活動範圍（branch＝分會活動、region＝督導區活動）；
 * 督導區活動的團報設定（團報期間、狀態、接駁地點、團報須知、活動服尺寸與參考圖）、各督導區的團報主檔與名單。
 */
export async function upgradeToV19(): Promise<void> {
  const db = getDb();
  const ecols = new Set((await db.execute('PRAGMA table_info(sia_events)')).rows.map((r) => String((r as unknown as { name: string }).name)));
  if (!ecols.has('scope')) await db.execute("ALTER TABLE sia_events ADD COLUMN scope TEXT NOT NULL DEFAULT 'branch'");
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_region_event_info (
    event_id TEXT PRIMARY KEY, group_start TEXT NOT NULL DEFAULT '', group_end TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
    shuttle TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', sizes_json TEXT NOT NULL DEFAULT '[]',
    size_image TEXT NOT NULL DEFAULT '', size_image_type TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_group_regs (
    id TEXT PRIMARY KEY, event_id TEXT NOT NULL, region_id TEXT NOT NULL,
    leader_name TEXT NOT NULL DEFAULT '', leader_email TEXT NOT NULL DEFAULT '', leader_phone TEXT NOT NULL DEFAULT '',
    temple TEXT NOT NULL DEFAULT '', temple_city TEXT NOT NULL DEFAULT '', temple_district TEXT NOT NULL DEFAULT '', temple_address TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT 'region', updated_by TEXT NOT NULL DEFAULT 'region',
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_id, region_id))`);
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_group_members (
    id TEXT PRIMARY KEY, reg_id TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, branch_id TEXT NOT NULL DEFAULT '',
    branch_code TEXT NOT NULL DEFAULT '', branch_name TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', age INTEGER,
    phone TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', shirt_size TEXT NOT NULL DEFAULT '', shuttle TEXT NOT NULL DEFAULT '')`);
  await db.execute('CREATE INDEX IF NOT EXISTS idx_sia_group_regs_event ON sia_group_regs(event_id)');
  // 督導區活動的主辦單位占位：永久停用的總會督導區與分會（不會出現在清單、不可登入）
  await db.execute({ sql: `INSERT OR IGNORE INTO sia_regions (id, code, name, active, deactivated_reason) VALUES (?, ?, '總會（督導區活動）', 0, 'system')`, args: ['RG-HQ-HOST', 'HQ-HOST'] });
  await db.execute({ sql: `INSERT OR IGNORE INTO sia_branches (id, code, name, region_id, active, deactivated_reason) VALUES (?, ?, '督導區活動（總會主辦）', ?, 0, 'system')`, args: ['BR-HQ-HOST', 'HQ-HOST', 'RG-HQ-HOST'] });
  await db.execute('CREATE INDEX IF NOT EXISTS idx_sia_group_members_reg ON sia_group_members(reg_id)');
}

/** v20：團體管理（佛光山別分院／道場），預設匯入 團體_20261228.xlsx 的 54 個團體 */
export async function upgradeToV20(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_groups (
    id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, zip TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', district TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, deactivated_at TEXT, deactivated_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const has = await db.execute('SELECT COUNT(*) AS c FROM sia_groups');
  if (Number((has.rows[0] as unknown as { c: number }).c) > 0) return;
  const { default: master } = await import('@/data/group-master.json');
  const { groupId } = await import('@/lib/groups');
  for (const g of master as { name: string; zip: string; city: string; district: string; address: string }[]) {
    await db.execute({ sql: 'INSERT OR IGNORE INTO sia_groups (id, name, zip, city, district, address) VALUES (?,?,?,?,?,?)',
      args: [groupId(g.name), g.name, g.zip, g.city, g.district, g.address] });
  }
}

/** v21：平台更名為「永續影響力評估」：已存的寄件者名稱一併更新（後台自訂的其他名稱不動） */
export async function upgradeToV21(): Promise<void> {
  await getDb().execute(`UPDATE sia_settings SET value = REPLACE(value, 'SIA 社會影響力評估', '永續影響力評估'), updated_at = datetime('now')
    WHERE key IN ('mail_from_name', 'region_mail_from_name') AND value LIKE '%SIA 社會影響力評估%'`);
}

/** v22：佛光會職稱改為後台「參數設定」動態維護，預設帶入原本的 10 個職稱 */
export async function upgradeToV22(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_group_titles (
    id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const has = await db.execute('SELECT COUNT(*) AS c FROM sia_group_titles');
  if (Number((has.rows[0] as unknown as { c: number }).c) > 0) return;
  const { GROUP_TITLES } = await import('@/lib/group');
  let i = 0;
  for (const name of GROUP_TITLES) {
    i++;
    await db.execute({ sql: 'INSERT OR IGNORE INTO sia_group_titles (id, name, sort_order) VALUES (?,?,?)', args: [`GT-${String(i).padStart(3, '0')}`, name, i * 10] });
  }
}

/** v23：活動類型改為後台「參數設定」動態維護，預設帶入原本的 3 個類型（沿用原本的問卷模板） */
export async function upgradeToV23(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_event_types (
    key TEXT PRIMARY KEY, label TEXT NOT NULL UNIQUE, template_id TEXT NOT NULL, base_key TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const has = await db.execute('SELECT COUNT(*) AS c FROM sia_event_types');
  if (Number((has.rows[0] as unknown as { c: number }).c) > 0) return;
  const { EVENT_TYPE_LIST } = await import('@/lib/event-types');
  let i = 0;
  for (const t of EVENT_TYPE_LIST) {
    i++;
    await db.execute({ sql: 'INSERT OR IGNORE INTO sia_event_types (key, label, template_id, base_key, sort_order) VALUES (?,?,?,?,?)', args: [t.key, t.label, t.templateId, t.key, i * 10] });
  }
}

/**
 * v24：活動服尺寸改到「參數設定」依活動類型設定；督導區活動只設定「是否需要活動服」。
 * 各活動類型先沿用該類型最近修改的督導區活動的尺寸與參考圖。
 */
export async function upgradeToV24(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_type_sizes (
    event_type TEXT PRIMARY KEY, sizes_json TEXT NOT NULL DEFAULT '[]', size_image TEXT NOT NULL DEFAULT '', size_image_type TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const cols = new Set((await db.execute('PRAGMA table_info(sia_region_event_info)')).rows.map((r) => String((r as unknown as { name: string }).name)));
  if (!cols.has('need_shirt')) await db.execute('ALTER TABLE sia_region_event_info ADD COLUMN need_shirt INTEGER NOT NULL DEFAULT 1');
  const types = (await db.execute('SELECT key, label FROM sia_event_types')).rows as unknown as { key: string; label: string }[];
  for (const t of types) {
    const has = await db.execute({ sql: 'SELECT 1 FROM sia_type_sizes WHERE event_type = ?', args: [t.key] });
    if (has.rows.length) continue;
    const src = (await db.execute({ sql: `SELECT i.sizes_json, i.size_image, i.size_image_type FROM sia_region_event_info i JOIN sia_events e ON e.id = i.event_id
      WHERE e.type = ? AND i.sizes_json <> '[]' ORDER BY i.updated_at DESC LIMIT 1`, args: [t.label] })).rows[0] as unknown as { sizes_json: string; size_image: string; size_image_type: string } | undefined;
    if (!src) continue;
    await db.execute({ sql: 'INSERT INTO sia_type_sizes (event_type, sizes_json, size_image, size_image_type) VALUES (?,?,?,?)',
      args: [t.key, src.sizes_json, src.size_image ?? '', src.size_image_type ?? ''] });
  }
}

/**
 * v25：功德金改到「參數設定」依活動類型設定；督導區活動新增「是否需要功德金」。
 * 已有督導區活動的活動類型，沿用原本的全站設定（帳號格式、單筆金額）與變更紀錄。
 */
export async function upgradeToV25(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_type_fees (
    event_type TEXT PRIMARY KEY, format TEXT NOT NULL, unit INTEGER NOT NULL, legacy INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const cols = new Set((await db.execute('PRAGMA table_info(sia_region_event_info)')).rows.map((r) => String((r as unknown as { name: string }).name)));
  if (!cols.has('need_fee')) await db.execute('ALTER TABLE sia_region_event_info ADD COLUMN need_fee INTEGER NOT NULL DEFAULT 1');
  const { DEFAULT_GROUP_FEE } = await import('@/lib/group-fee');
  const st = (await db.execute("SELECT key, value FROM sia_settings WHERE key IN ('group_fee_format','group_fee_unit')")).rows as unknown as { key: string; value: string }[];
  const m = Object.fromEntries(st.map((r) => [r.key, r.value]));
  const format = m.group_fee_format || DEFAULT_GROUP_FEE.format;
  const unit = m.group_fee_unit != null && Number.isFinite(Number(m.group_fee_unit)) ? Number(m.group_fee_unit) : DEFAULT_GROUP_FEE.unit;
  const types = (await db.execute(`SELECT DISTINCT t.key FROM sia_event_types t JOIN sia_events e ON e.type = t.label WHERE COALESCE(e.scope,'branch') = 'region'`)).rows as unknown as { key: string }[];
  for (const t of types) {
    await db.execute({ sql: 'INSERT OR IGNORE INTO sia_type_fees (event_type, format, unit, legacy) VALUES (?,?,?,1)', args: [t.key, format, unit] });
  }
}

/**
 * v26：問卷模板的「預設版本」改存在資料庫（default_json / default_description）。
 * 升級當下的模板內容（已審核版本）即為預設，「還原預設」會還原成這個版本。
 */
export async function upgradeToV26(): Promise<void> {
  const db = getDb();
  const cols = new Set((await db.execute('PRAGMA table_info(sia_question_sets)')).rows.map((r) => String((r as unknown as { name: string }).name)));
  if (!cols.has('default_json')) await db.execute('ALTER TABLE sia_question_sets ADD COLUMN default_json TEXT');
  if (!cols.has('default_description')) await db.execute('ALTER TABLE sia_question_sets ADD COLUMN default_description TEXT');
  await db.execute('UPDATE sia_question_sets SET default_json = questions_json, default_description = description WHERE default_json IS NULL');
}

/**
 * v27：問卷參數設定（SROI 運算設定）改為版本化，並新增活動的 SROI 填報資料。
 * 第 1 版依《問卷參數設定_SROI選項運算邏輯_20270101.xlsx》建立：成果指標、活動類型勾選與年限上限、1,028 筆選項對應。
 */
export async function upgradeToV27(): Promise<void> {
  const db = getDb();
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_sroi_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, config_json TEXT NOT NULL, actor TEXT NOT NULL DEFAULT 'system',
    reason TEXT NOT NULL DEFAULT '', changes_json TEXT NOT NULL DEFAULT '[]', affected_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  await db.execute(`CREATE TABLE IF NOT EXISTS sia_event_sroi (
    event_id TEXT PRIMARY KEY, actual_count INTEGER, extra_cadre_hours REAL NOT NULL DEFAULT 0,
    manual_json TEXT NOT NULL DEFAULT '{}', disabled_json TEXT NOT NULL DEFAULT '[]',
    updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  const has = (await db.execute('SELECT COUNT(*) AS c FROM sia_sroi_versions')).rows[0] as unknown as { c: number };
  if (Number(has.c) > 0) return;
  const { defaultSroiConfig } = await import('./sroi-defaults');
  const types = (await db.execute('SELECT key, base_key FROM sia_event_types')).rows as unknown as { key: string; base_key: string }[];
  const cfg = defaultSroiConfig(types);
  await db.execute({ sql: `INSERT INTO sia_sroi_versions (config_json, actor, reason, changes_json) VALUES (?, 'system', ?, '[]')`,
    args: [JSON.stringify(cfg), '初始設定：依《問卷參數設定_SROI選項運算邏輯_20270101.xlsx》建立成果指標、活動類型設定與 1,028 筆選項對應'] });
}
