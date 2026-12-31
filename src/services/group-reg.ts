import { all, batch, one, run } from '@/adapters/db';
import { titleNames } from './group-titles';
import { listTypeSizes, sizesForType, type TypeSizes } from './type-sizes';
import { feeForType, listTypeFees } from './group-fee';
import type { GroupFee } from '@/lib/group-fee';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { listEvents, type EventWithStats } from './events';
import { shortId, normalizePhone, taipeiDate } from '@/lib/util';
import {
  GROUP_SHUTTLE, MAX_MEMBERS, NO_SHIRT, isBlankMember, missingFields, missingMessage, streetOf,
  type GroupMember, type GroupRegInput, type RegionEventInfo, type TempleOption,
} from '@/lib/group';
import { TW_CITIES } from '@/lib/tw-geo';

export class GroupError extends Error {
  constructor(message: string, public status = 400, public fields?: Record<string, string>, public rows?: string[]) { super(message); }
}

// ───────────── 督導區活動的團報設定 ─────────────
type InfoRow = { event_id: string; group_start: string; group_end: string; active: number; shuttle: string; notes: string; need_shirt: number | null; need_fee: number | null };
const INFO_COLS = 'event_id, group_start, group_end, active, shuttle, notes, need_shirt, need_fee';

/** 活動服尺寸與參考圖跟著活動類型走（「參數設定」→「活動服尺寸」） */
const toInfo = (r: InfoRow | null, ts: TypeSizes | null, fee: GroupFee | null): RegionEventInfo => ({
  need_fee: r?.need_fee == null ? true : Number(r.need_fee) === 1, fee,
  group_start: r?.group_start ?? '', group_end: r?.group_end ?? '', active: r ? Number(r.active) === 1 : true,
  shuttle: r?.shuttle ?? '', notes: r?.notes ?? '', need_shirt: r?.need_shirt == null ? true : Number(r.need_shirt) === 1,
  sizes: ts?.sizes ?? [], has_image: !!ts?.has_image, sizes_configured: !!ts?.configured, type_key: ts?.key ?? '', image_v: (ts?.updated_at ?? '').replace(/\D/g, ''),
});

export async function getRegionEventInfo(eventId: string): Promise<RegionEventInfo> {
  await ensureDb();
  const ev = await one<{ type: string }>('SELECT type FROM sia_events WHERE id = ?', [eventId]);
  const [r, ts, fee] = await Promise.all([one<InfoRow>(`SELECT ${INFO_COLS} FROM sia_region_event_info WHERE event_id = ?`, [eventId]), ev ? sizesForType(ev.type) : null, ev ? feeForType(ev.type) : null]);
  return toInfo(r, ts, fee);
}

export async function saveRegionEventInfo(eventId: string, info: Pick<RegionEventInfo, 'group_start' | 'group_end' | 'active' | 'shuttle' | 'notes' | 'need_shirt' | 'need_fee'>) {
  await run(`INSERT INTO sia_region_event_info (event_id, group_start, group_end, active, shuttle, notes, need_shirt, need_fee, updated_at)
             VALUES (?,?,?,?,?,?,?,?,datetime('now'))
             ON CONFLICT(event_id) DO UPDATE SET group_start = excluded.group_start, group_end = excluded.group_end, active = excluded.active,
               shuttle = excluded.shuttle, notes = excluded.notes, need_shirt = excluded.need_shirt, need_fee = excluded.need_fee, updated_at = excluded.updated_at`,
    [eventId, info.group_start, info.group_end, info.active ? 1 : 0, info.shuttle.slice(0, 200), info.notes.slice(0, 4000), info.need_shirt ? 1 : 0, info.need_fee ? 1 : 0]);
}

/** 團報期間與狀態：前台只顯示「啟用」且今天落在團報期間內的活動 */
export function isOpenForGroup(info: RegionEventInfo, today = taipeiDate()): boolean {
  return info.active && !!info.group_start && !!info.group_end && info.group_start <= today && today <= info.group_end;
}

export interface RegionEventRow extends EventWithStats { info: RegionEventInfo; regs: number; members: number }

/** 督導區活動清單（含團報設定與團報統計） */
export async function listRegionEvents(): Promise<RegionEventRow[]> {
  const events = await listEvents({ scope: 'region' });
  if (!events.length) return [];
  const [infos, sizes, fees] = await Promise.all([all<InfoRow>(`SELECT ${INFO_COLS} FROM sia_region_event_info`), listTypeSizes(), listTypeFees()]);
  const byLabel = new Map(sizes.map((s) => [s.label, s]));
  const feeBy = new Map(fees.map((f) => [f.label, f.fee]));
  const stats = await all<{ event_id: string; regs: number; members: number }>(
    `SELECT g.event_id, COUNT(DISTINCT g.id) AS regs, COUNT(m.id) AS members FROM sia_group_regs g LEFT JOIN sia_group_members m ON m.reg_id = g.id GROUP BY g.event_id`);
  const im = new Map(infos.map((i) => [i.event_id, i])), sm = new Map(stats.map((s) => [s.event_id, s]));
  return events.map((e) => ({ ...e, info: toInfo(im.get(e.id) ?? null, byLabel.get(e.type) ?? null, feeBy.get(e.type) ?? null), regs: Number(sm.get(e.id)?.regs ?? 0), members: Number(sm.get(e.id)?.members ?? 0) }));
}

/** 前台：目前可團報的活動 */
export async function listOpenRegionEvents(): Promise<RegionEventRow[]> {
  const today = taipeiDate();
  return (await listRegionEvents()).filter((e) => isOpenForGroup(e.info, today));
}

// ───────────── 團報主檔與名單 ─────────────
export interface GroupReg extends Omit<GroupRegInput, 'members'> {
  id: string; event_id: string; region_id: string; region_code: string; region_name: string; area: string;
  created_by: string; updated_by: string; created_at: string; updated_at: string; members: GroupMember[];
}

export async function getRegistration(eventId: string, regionId: string): Promise<GroupReg | null> {
  await ensureDb();
  const g = await one<Omit<GroupReg, 'members'>>(
    `SELECT g.*, r.code AS region_code, r.name AS region_name, r.area FROM sia_group_regs g JOIN sia_regions r ON r.id = g.region_id WHERE g.event_id = ? AND g.region_id = ?`, [eventId, regionId]);
  if (!g) return null;
  return { ...g, members: await membersOf(g.id) };
}

export async function getRegistrationById(regId: string): Promise<GroupReg | null> {
  await ensureDb();
  const g = await one<Omit<GroupReg, 'members'>>(
    `SELECT g.*, r.code AS region_code, r.name AS region_name, r.area FROM sia_group_regs g JOIN sia_regions r ON r.id = g.region_id WHERE g.id = ?`, [regId]);
  if (!g) return null;
  return { ...g, members: await membersOf(g.id) };
}

async function membersOf(regId: string): Promise<GroupMember[]> {
  const rows = await all<GroupMember & { age: number | null }>(
    'SELECT branch_id, branch_code, branch_name, name, age, phone, title, shirt_size, shuttle FROM sia_group_members WHERE reg_id = ? ORDER BY seq', [regId]);
  return rows.map((m) => ({ ...m, age: m.age == null ? null : Number(m.age) }));
}

export interface RegSummary {
  id: string; event_id: string; region_id: string; region_code: string; region_name: string; area: string;
  leader_name: string; leader_phone: string; leader_email: string; temple: string; members: number; shuttle: number;
  created_by: string; updated_by: string; created_at: string; updated_at: string;
}

/** 後台：某活動的各督導區團報狀況 */
export async function listRegistrations(eventId: string): Promise<RegSummary[]> {
  await ensureDb();
  return all<RegSummary>(
    `SELECT g.id, g.event_id, g.region_id, r.code AS region_code, r.name AS region_name, r.area, g.leader_name, g.leader_phone, g.leader_email, g.temple,
            (SELECT COUNT(*) FROM sia_group_members m WHERE m.reg_id = g.id) AS members,
            (SELECT COUNT(*) FROM sia_group_members m WHERE m.reg_id = g.id AND m.shuttle = '需要') AS shuttle,
            g.created_by, g.updated_by, g.created_at, g.updated_at
     FROM sia_group_regs g JOIN sia_regions r ON r.id = g.region_id WHERE g.event_id = ? ORDER BY r.code`, [eventId]);
}

/** 轄下分會（團報名單的分會下拉選單） */
/** 所屬別分院選項：啟用中的團體，本督導區分會所隸屬的團體排前面 */
export async function templeOptions(regionId: string): Promise<TempleOption[]> {
  const rows = await all<Omit<TempleOption, 'mine'> & { mine: number }>(
    `SELECT g.name, g.zip, g.city, g.district, g.address,
            EXISTS (SELECT 1 FROM sia_branches b WHERE b.region_id = ? AND b.active = 1 AND b.temple = g.name) AS mine
     FROM sia_groups g WHERE g.active = 1`, [regionId]);
  const ci = (c: string) => { const i = TW_CITIES.indexOf(c); return i < 0 ? 99 : i; };
  return rows.map((r) => ({ ...r, mine: Number(r.mine) === 1 }))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || ci(a.city) - ci(b.city) || a.name.localeCompare(b.name, 'zh-Hant-TW'));
}

export async function regionBranches(regionId: string) {
  return all<{ id: string; code: string; name: string }>('SELECT id, code, name FROM sia_branches WHERE region_id = ? AND active = 1 ORDER BY code', [regionId]);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 檢查並整理團報資料；錯誤一次列出 */
export async function validateRegistration(eventId: string, regionId: string, input: GroupRegInput) {
  const info = await getRegionEventInfo(eventId);
  const sizes = [...info.sizes, NO_SHIRT];
  const shirt = info.need_shirt;
  const branches = await regionBranches(regionId);
  const byId = new Map(branches.map((b) => [b.id, b])), byCode = new Map(branches.map((b) => [b.code.toUpperCase(), b]));
  const fields: Record<string, string> = {};
  const t = (s: string | undefined, n: number) => (s ?? '').trim().slice(0, n);
  const head = {
    leader_name: t(input.leader_name, 30), leader_email: t(input.leader_email, 120), leader_phone: t(input.leader_phone, 30), temple: t(input.temple, 60),
    temple_city: t(input.temple_city, 10), temple_district: t(input.temple_district, 10), temple_address: t(input.temple_address, 120),
  };
  if (!head.leader_name) fields.leader_name = '請輸入督導長姓名';
  if (!head.leader_email) fields.leader_email = '請輸入督導長電子郵件';
  else if (!EMAIL.test(head.leader_email)) fields.leader_email = '電子郵件格式不正確';
  if (!head.leader_phone) fields.leader_phone = '請輸入督導長聯絡電話';
  else if (!/^[0-9+\-()#\s]{8,20}$/.test(head.leader_phone)) fields.leader_phone = '聯絡電話格式不正確';
  // 所屬別分院與道場地址一律以後台「團體管理」的資料為準
  if (!head.temple) fields.temple = '請選擇所屬別分院';
  else {
    const g = await one<{ name: string; city: string; district: string; address: string; active: number }>(
      'SELECT name, city, district, address, active FROM sia_groups WHERE name = ?', [head.temple]);
    const prev = await one<{ temple: string }>('SELECT temple FROM sia_group_regs WHERE event_id = ? AND region_id = ?', [eventId, regionId]);
    if (!g || (Number(g.active) !== 1 && prev?.temple !== g.name)) fields.temple = '請從團體名單選擇所屬別分院';
    else Object.assign(head, { temple_city: g.city, temple_district: g.district, temple_address: streetOf(g) });
  }

  // 佛光會職稱：後台「參數設定」的職稱，以及這份團報原本已存的職稱（職稱刪除後，舊資料仍可原樣保存）
  const titles = new Set(await titleNames());
  const keep = await all<{ title: string }>(
    'SELECT DISTINCT m.title FROM sia_group_members m JOIN sia_group_regs r ON r.id = m.reg_id WHERE r.event_id = ? AND r.region_id = ?', [eventId, regionId]);
  keep.forEach((k) => k.title && titles.add(k.title));
  const rowErrors: string[] = [];
  const members: GroupMember[] = [];
  const phones = new Map<string, number>();
  (input.members ?? []).forEach((raw, i) => {
    const m: GroupMember = {
      branch_id: t(raw.branch_id, 40), branch_code: t(raw.branch_code, 10).toUpperCase(), branch_name: t(raw.branch_name, 40), name: t(raw.name, 30),
      age: raw.age == null || (raw.age as unknown) === '' ? null : Number(raw.age), phone: t(raw.phone, 20), title: t(raw.title, 20), shirt_size: t(raw.shirt_size, 30), shuttle: t(raw.shuttle, 10),
    };
    if (!shirt) m.shirt_size = ''; // 不需要活動服的活動不收尺寸
    if (isBlankMember(m)) return;
    const n = i + 1, errs: string[] = [];
    // 7 個欄位（分會、姓名、年齡、手機號碼、佛光會職稱、活動服尺寸、是否需要接駁）有填任一欄就要全部填寫
    const missing = missingFields(m, shirt);
    if (missing.length) rowErrors.push(missingMessage(n, missing));
    const b = (m.branch_id && byId.get(m.branch_id)) || (m.branch_code && byCode.get(m.branch_code)) || null;
    if (!b) { if (m.branch_code || m.branch_id) errs.push(`分會「${m.branch_code || m.branch_name}」不在本督導區`); }
    else { m.branch_id = b.id; m.branch_code = b.code; m.branch_name = b.name; }
    if (m.age != null && (!Number.isInteger(m.age) || m.age < 1 || m.age > 120)) errs.push('年齡需為 1～120 的整數');
    if (!m.phone) { /* 已列在尚未填寫 */ }
    else {
      const p = normalizePhone(m.phone);
      if (!p) errs.push('手機號碼需為 09 開頭的 10 碼');
      else { m.phone = p; if (phones.has(p)) errs.push(`手機號碼與序號${phones.get(p)}重複`); else phones.set(p, n); }
    }
    if (m.title && !titles.has(m.title)) errs.push(`佛光會職稱「${m.title}」不在選項中`);
    if (m.shirt_size && !sizes.includes(m.shirt_size)) errs.push(`活動服尺寸「${m.shirt_size}」不在選項中`);
    if (m.shuttle && !(GROUP_SHUTTLE as readonly string[]).includes(m.shuttle)) errs.push(`是否需要接駁「${m.shuttle}」不在選項中`);
    if (errs.length) rowErrors.push(`序號${n}：${errs.join('、')}`);
    members.push(m);
  });
  if (!members.length) rowErrors.unshift('團報名單至少需要 1 位');
  if (members.length > MAX_MEMBERS) rowErrors.unshift(`團報名單最多 ${MAX_MEMBERS} 位`);
  if (Object.keys(fields).length || rowErrors.length) {
    throw new GroupError(rowErrors.length ? `團報名單有 ${rowErrors.length} 個問題，請修正後再送出` : '請確認紅色標示的欄位', 422, fields, rowErrors.slice(0, 50));
  }
  return { head, members };
}

/**
 * 儲存團報（每個督導區每個活動一份；已有就更新）。
 * 督導區自己送出時必須在團報期間內、活動啟用中；後台可隨時新增、修改。
 */
export async function saveRegistration(eventId: string, regionId: string, input: GroupRegInput, actor: { by: 'region' | 'admin'; label: string }) {
  await ensureDb();
  const ev = await one<{ id: string; scope: string; name: string }>('SELECT id, scope, name FROM sia_events WHERE id = ?', [eventId]);
  if (!ev || ev.scope !== 'region') throw new GroupError('找不到這個督導區活動', 404);
  const region = await one<{ id: string; code: string; name: string }>('SELECT id, code, name FROM sia_regions WHERE id = ?', [regionId]);
  if (!region) throw new GroupError('找不到督導區', 404);
  if (actor.by === 'region' && !isOpenForGroup(await getRegionEventInfo(eventId))) throw new GroupError('此活動目前不在團報期間，無法送出或修改；如需協助請聯繫總會', 403);
  const { head, members } = await validateRegistration(eventId, regionId, input);
  const cur = await one<{ id: string }>('SELECT id FROM sia_group_regs WHERE event_id = ? AND region_id = ?', [eventId, regionId]);
  const id = cur?.id ?? shortId('GR', 10);
  const stmts: { sql: string; args: (string | number | null)[] }[] = [];
  if (cur) {
    stmts.push({ sql: `UPDATE sia_group_regs SET leader_name=?, leader_email=?, leader_phone=?, temple=?, temple_city=?, temple_district=?, temple_address=?, updated_by=?, updated_at=datetime('now') WHERE id=?`,
      args: [head.leader_name, head.leader_email, head.leader_phone, head.temple, head.temple_city, head.temple_district, head.temple_address, actor.by, id] });
    stmts.push({ sql: 'DELETE FROM sia_group_members WHERE reg_id = ?', args: [id] });
  } else {
    stmts.push({ sql: `INSERT INTO sia_group_regs (id, event_id, region_id, leader_name, leader_email, leader_phone, temple, temple_city, temple_district, temple_address, created_by, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [id, eventId, regionId, head.leader_name, head.leader_email, head.leader_phone, head.temple, head.temple_city, head.temple_district, head.temple_address, actor.by, actor.by] });
  }
  members.forEach((m, i) => stmts.push({
    sql: `INSERT INTO sia_group_members (id, reg_id, seq, branch_id, branch_code, branch_name, name, age, phone, title, shirt_size, shuttle) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    args: [shortId('GM', 12), id, i + 1, m.branch_id, m.branch_code, m.branch_name, m.name, m.age, m.phone, m.title, m.shirt_size, m.shuttle],
  }));
  stmts.push({ sql: 'INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)',
    args: [actor.label, cur ? 'group.update' : 'group.create', `${eventId}/${region.code}`, `${ev.name}｜${region.code} ${region.name}｜${members.length} 人${actor.by === 'admin' ? '（後台）' : ''}`] });
  await batch(stmts);
  return { id, created: !cur, members: members.length };
}

export async function deleteRegistration(regId: string, actor = 'admin') {
  const g = await getRegistrationById(regId);
  if (!g) throw new GroupError('找不到這份團報', 404);
  await batch([
    { sql: 'DELETE FROM sia_group_members WHERE reg_id = ?', args: [regId] },
    { sql: 'DELETE FROM sia_group_regs WHERE id = ?', args: [regId] },
  ]);
  await audit(actor, 'group.delete', `${g.event_id}/${g.region_code}`, `${g.region_code} ${g.region_name}｜${g.members.length} 人`);
}
