import { all, one, run, batch } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import type { Branch, Region } from '@/lib/types';
import { hashPhone, hashPin, newPin, verifyPin } from '@/lib/security';
import { maskPhone, shortId } from '@/lib/util';

export async function listRegions(): Promise<(Region & { branches: number })[]> {
  await ensureDb();
  const rows = await all<Region & { branches: number }>(
    "SELECT r.*, (SELECT COUNT(*) FROM sia_branches b WHERE b.region_id = r.id) AS branches FROM sia_regions r WHERE r.code NOT LIKE 'HQ-%' ORDER BY r.code");
  return rows.map((r) => ({ ...r, branches: Number(r.branches) }));
}

type BranchRow = Omit<Branch, 'active'> & { active: number; events: number; has_pin: number; area: string; temple: string; email: string; region_code: string;
  updated_at: string; deactivated_at: string | null; deactivated_reason: string; pin_issued_at: string | null };

export type BranchAccount = Branch & { events: number; login_enabled: boolean; area: string; temple: string; email: string; region_code: string;
  updated_at: string; deactivated_at: string | null; deactivated_reason: string; pin_issued_at: string | null };

export async function listBranches(): Promise<BranchAccount[]> {
  await ensureDb();
  const rows = await all<BranchRow>(
    `SELECT b.id, b.code, b.name, b.region_id, r.name AS region_name, r.code AS region_code, b.area, b.temple, b.email,
            b.contact_name, b.contact_phone_masked, b.active, b.created_at, b.updated_at, b.deactivated_at, b.deactivated_reason, b.pin_issued_at,
            CASE WHEN b.pin_hash <> '' THEN 1 ELSE 0 END AS has_pin,
            (SELECT COUNT(*) FROM sia_events e WHERE e.branch_id = b.id) AS events
     FROM sia_branches b JOIN sia_regions r ON r.id = b.region_id WHERE b.code NOT LIKE 'HQ-%' ORDER BY b.code`);
  return rows.map(({ has_pin, ...r }) => ({ ...r, active: Number(r.active) === 1, events: Number(r.events), login_enabled: Number(has_pin) === 1 }));
}

export async function getBranchByCode(code: string) {
  await ensureDb();
  return one<{ id: string; code: string; name: string; pin_hash: string; active: number; region_id: string }>(
    'SELECT id, code, name, pin_hash, active, region_id FROM sia_branches WHERE code = ?', [code.trim().toUpperCase()]);
}

export async function verifyBranchLogin(code: string, pin: string): Promise<{ ok: true; branch: { id: string; code: string; name: string } } | { ok: false; reason: 'invalid' | 'not_enabled' }> {
  const b = await getBranchByCode(code);
  if (!b || Number(b.active) !== 1) return { ok: false, reason: 'invalid' };
  if (!b.pin_hash) return { ok: false, reason: 'not_enabled' };
  return verifyPin(pin.trim(), b.pin_hash) ? { ok: true, branch: b } : { ok: false, reason: 'invalid' };
}

export async function createBranch(input: { code: string; name: string; region_id: string; contact_name: string; contact_phone: string }): Promise<string> {
  await ensureDb();
  const pin = newPin();
  const id = shortId('BR', 6);
  const code = input.code.trim().toUpperCase();
  const phoneHash = input.contact_phone ? hashPhone(input.contact_phone) : '';
  const masked = input.contact_phone ? maskPhone(input.contact_phone) : '';
  await batch([
    { sql: `INSERT INTO sia_branches (id, code, name, region_id, contact_name, contact_phone_masked, contact_phone_hash, pin_hash) VALUES (?,?,?,?,?,?,?,?)`,
      args: [id, code, input.name, input.region_id, input.contact_name, masked, phoneHash, hashPin(pin)] },
    { sql: `INSERT INTO sia_branch_contacts (id, branch_id, contact_name, contact_phone_masked, started_at) VALUES (?,?,?,?,datetime('now'))`,
      args: [shortId('BC', 6), id, input.contact_name, masked] },
  ]);
  return pin;
}

/** 會長／聯絡人交接：只更新現任聯絡人並保存歷史，活動歸屬不變 */
export async function handoverContact(branchId: string, name: string, phone: string): Promise<void> {
  const masked = maskPhone(phone);
  await batch([
    { sql: `UPDATE sia_branch_contacts SET ended_at = datetime('now') WHERE branch_id = ? AND ended_at IS NULL`, args: [branchId] },
    { sql: `INSERT INTO sia_branch_contacts (id, branch_id, contact_name, contact_phone_masked, started_at) VALUES (?,?,?,?,datetime('now'))`,
      args: [shortId('BC', 6), branchId, name, masked] },
    { sql: `UPDATE sia_branches SET contact_name = ?, contact_phone_masked = ?, contact_phone_hash = ? WHERE id = ?`,
      args: [name, masked, hashPhone(phone), branchId] },
  ]);
}

export async function resetBranchPin(branchId: string): Promise<string> {
  const pin = newPin();
  await run(`UPDATE sia_branches SET pin_hash = ?, pin_issued_at = datetime('now') WHERE id = ?`, [hashPin(pin), branchId]);
  return pin;
}

export async function setBranchActive(branchId: string, active: boolean): Promise<void> {
  if (active) await run(`UPDATE sia_branches SET active = 1, deactivated_at = NULL, deactivated_reason = '', updated_at = datetime('now') WHERE id = ?`, [branchId]);
  else await run(`UPDATE sia_branches SET active = 0, deactivated_at = datetime('now'), deactivated_reason = 'manual', updated_at = datetime('now') WHERE id = ? AND active = 1`, [branchId]);
}

export async function contactHistory(branchId: string) {
  return all<{ contact_name: string; contact_phone_masked: string; started_at: string; ended_at: string | null }>(
    'SELECT contact_name, contact_phone_masked, started_at, ended_at FROM sia_branch_contacts WHERE branch_id = ? ORDER BY started_at DESC', [branchId]);
}

/** 以完整手機號碼找出現任聯絡人相符的分會 id（號碼格式不正確時回傳空陣列） */
export async function findBranchIdsByPhone(raw: string): Promise<string[]> {
  await ensureDb();
  let h: string;
  try { h = hashPhone(raw); } catch { return []; }
  const rows = await all<{ id: string }>('SELECT id FROM sia_branches WHERE contact_phone_hash = ?', [h]);
  return rows.map((r) => r.id);
}

/**
 * 登入頁提示用：目前已開通登入（有驗證碼且啟用中）的分會。
 * 示範分會的預設驗證碼仍有效時才一併提供；其他分會的驗證碼只存雜湊，不會顯示。
 */
export async function listEnabledBranchHints(demo: { code: string; pin: string }[]): Promise<{ code: string; name: string; region: string; pin: string | null }[]> {
  await ensureDb();
  const rows = await all<{ code: string; name: string; region: string; pin_hash: string }>(
    `SELECT b.code, b.name, r.name AS region, b.pin_hash FROM sia_branches b JOIN sia_regions r ON r.id = b.region_id
     WHERE b.active = 1 AND b.pin_hash <> '' ORDER BY b.code`);
  const demoPin = new Map(demo.map((d) => [d.code, d.pin]));
  return rows.map((r) => {
    const p = demoPin.get(r.code);
    return { code: r.code, name: r.name, region: r.region, pin: p && verifyPin(p, r.pin_hash) ? p : null };
  });
}
