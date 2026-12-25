import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { syncOrganization, type SyncResult } from './migrations';
import { ORG_CSV_HEADER, type OrgRow } from '@/lib/org';
import { safeJson, shortId } from '@/lib/util';

export interface OrgBranch {
  id: string; code: string; name: string; region_id: string; region_name: string; region_code: string;
  verify_status: string; discrepancy: string; alt_name: string; basis: string; source_url: string; refs: string[]; note: string;
  contact_name: string; contact_phone_masked: string; active: boolean; login_enabled: boolean; events: number; updated_at: string;
}

export interface OrgRegion { id: string; code: string; name: string; branches: number; active: number; events: number; toVerify: number }

type Raw = Omit<OrgBranch, 'refs' | 'active' | 'login_enabled' | 'events'> & { ref_urls: string; active: number; has_pin: number; events: number };

export async function listOrganization(opts: { includeInactive?: boolean } = {}): Promise<OrgBranch[]> {
  await ensureDb();
  const rows = await all<Raw>(
    `SELECT b.id, b.code, b.name, b.region_id, r.name AS region_name, r.code AS region_code, b.verify_status, b.discrepancy, b.alt_name,
            b.basis, b.source_url, b.ref_urls, b.note, b.contact_name, b.contact_phone_masked, b.active, b.updated_at,
            CASE WHEN b.pin_hash <> '' THEN 1 ELSE 0 END AS has_pin,
            (SELECT COUNT(*) FROM sia_events e WHERE e.branch_id = b.id) AS events
     FROM sia_branches b JOIN sia_regions r ON r.id = b.region_id
     WHERE b.code NOT LIKE 'HQ-%' ${opts.includeInactive ? '' : 'AND b.active = 1'}
     ORDER BY b.code`);
  return rows.map(({ ref_urls, active, has_pin, events, ...b }) => ({
    ...b, refs: safeJson<string[]>(ref_urls, []), active: Number(active) === 1, login_enabled: Number(has_pin) === 1, events: Number(events),
  }));
}

export async function listOrgRegions(): Promise<OrgRegion[]> {
  await ensureDb();
  const rows = await all<OrgRegion>(
    `SELECT r.id, r.code, r.name,
            (SELECT COUNT(*) FROM sia_branches b WHERE b.region_id = r.id) AS branches,
            (SELECT COUNT(*) FROM sia_branches b WHERE b.region_id = r.id AND b.active = 1) AS active,
            (SELECT COUNT(*) FROM sia_events e JOIN sia_branches b ON b.id = e.branch_id WHERE b.region_id = r.id) AS events,
            (SELECT COUNT(*) FROM sia_branches b WHERE b.region_id = r.id AND b.active = 1 AND (b.verify_status <> '原有資料' OR b.discrepancy <> '')) AS toVerify
     FROM sia_regions r WHERE r.code NOT LIKE 'HQ-%' ORDER BY r.code`);
  return rows.map((r) => ({ ...r, branches: Number(r.branches), active: Number(r.active), events: Number(r.events), toVerify: Number(r.toVerify) }));
}

/** 前台用：只回傳公開的組織資訊（代碼、名稱、督導區），不含聯絡人 */
export async function publicDirectory(): Promise<{ code: string; name: string; region: string }[]> {
  await ensureDb();
  return all<{ code: string; name: string; region: string }>(
    `SELECT b.code, b.name, r.name AS region FROM sia_branches b JOIN sia_regions r ON r.id = b.region_id WHERE b.active = 1 ORDER BY r.code, b.code`);
}

export async function findPublicBranch(code: string) {
  await ensureDb();
  return one<{ code: string; name: string; region: string; login_enabled: number }>(
    `SELECT b.code, b.name, r.name AS region, CASE WHEN b.pin_hash <> '' THEN 1 ELSE 0 END AS login_enabled
     FROM sia_branches b JOIN sia_regions r ON r.id = b.region_id WHERE b.code = ? AND b.active = 1`, [code.trim().toUpperCase()]);
}

export interface BranchInfoInput {
  name: string; region_id: string; verify_status: string; discrepancy: string; alt_name: string; basis: string;
  source_url: string; refs: string[]; note: string; active: boolean;
}

export async function updateBranchInfo(code: string, b: BranchInfoInput): Promise<boolean> {
  const n = await run(`UPDATE sia_branches SET name=?, region_id=?, verify_status=?, discrepancy=?, alt_name=?, basis=?, source_url=?, ref_urls=?, note=?, active=?, updated_at=datetime('now')
                       WHERE code=?`,
    [b.name, b.region_id, b.verify_status, b.discrepancy, b.alt_name, b.basis, b.source_url, JSON.stringify(b.refs), b.note, b.active ? 1 : 0, code]);
  return n > 0;
}

export async function createOrgBranch(code: string, b: BranchInfoInput): Promise<void> {
  await run(`INSERT INTO sia_branches (id, code, name, region_id, pin_hash, verify_status, discrepancy, alt_name, basis, source_url, ref_urls, note, active)
             VALUES (?,?,?,?,'',?,?,?,?,?,?,?,?)`,
    [`BR-${code}`, code, b.name, b.region_id, b.verify_status, b.discrepancy, b.alt_name, b.basis, b.source_url, JSON.stringify(b.refs), b.note, b.active ? 1 : 0]);
}

export async function createRegion(name: string): Promise<string> {
  await ensureDb();
  const codes = new Set((await all<{ code: string }>('SELECT code FROM sia_regions')).map((r) => r.code));
  let i = codes.size + 1;
  let code = `R${String(i).padStart(2, '0')}`;
  while (codes.has(code)) code = `R${String(++i).padStart(2, '0')}`;
  const id = `RG-${code}-${shortId('', 4)}`;
  await run('INSERT INTO sia_regions (id, code, name) VALUES (?,?,?)', [id, code, name]);
  return id;
}

export async function renameRegion(id: string, name: string): Promise<void> {
  await run('UPDATE sia_regions SET name = ? WHERE id = ?', [name, id]);
}

export async function deleteRegionIfEmpty(id: string): Promise<'ok' | 'not_empty'> {
  const c = await one<{ c: number }>('SELECT COUNT(*) AS c FROM sia_branches WHERE region_id = ?', [id]);
  if (Number(c?.c ?? 0) > 0) return 'not_empty';
  await run('DELETE FROM sia_regions WHERE id = ?', [id]);
  return 'ok';
}

export async function importOrganization(rows: OrgRow[]): Promise<SyncResult> {
  await ensureDb();
  return syncOrganization(rows);
}

export async function exportOrganizationCsv(): Promise<string> {
  const rows = await listOrganization({ includeInactive: true });
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const header = [...ORG_CSV_HEADER, '狀態', '登入開通', '活動數', '備註'];
  const lines = rows.map((b) => {
    const refs = [0, 1, 2, 3].map((i) => b.refs[i] ?? '');
    return [b.region_name, b.code, b.name, b.verify_status, b.discrepancy, b.alt_name, b.basis, b.source_url, ...refs,
      b.active ? '啟用' : '停用', b.login_enabled ? '已開通' : '未開通', String(b.events), b.note].map(esc).join(',');
  });
  return '\uFEFF' + [header.join(','), ...lines].join('\r\n');
}
