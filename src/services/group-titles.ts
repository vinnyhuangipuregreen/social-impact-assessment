import { all, batch, one } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { GROUP_TITLES } from '@/lib/group';

/** 佛光會職稱（後台「參數設定」→「佛光會職稱設定」維護；前台團報表單與 Excel 範例檔的下拉選單依此順序） */
export interface GroupTitle { id: string; name: string; sort_order: number; used: number; updated_at: string }

export class TitleError extends Error {
  constructor(message: string, public status = 422, public fields: Record<string, string> = {}) { super(message); }
}

export const TITLE_MAX = 20;

export async function listTitles(): Promise<GroupTitle[]> {
  await ensureDb();
  return all<GroupTitle>(`SELECT t.id, t.name, t.sort_order, t.updated_at,
      (SELECT COUNT(*) FROM sia_group_members m WHERE m.title = t.name) AS used
    FROM sia_group_titles t ORDER BY t.sort_order, t.name`);
}

/** 目前的職稱選項（依順序）；資料表還沒建立時回傳預設值 */
export async function titleNames(): Promise<string[]> {
  try {
    await ensureDb();
    const rows = await all<{ name: string }>('SELECT name FROM sia_group_titles ORDER BY sort_order, name');
    return rows.length ? rows.map((r) => r.name) : [...GROUP_TITLES];
  } catch { return [...GROUP_TITLES]; }
}

function cleanName(raw: string): string {
  const name = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!name) throw new TitleError('請輸入職稱名稱', 422, { name: '請輸入職稱名稱' });
  if (name.length > TITLE_MAX) throw new TitleError(`職稱名稱最多 ${TITLE_MAX} 個字`, 422, { name: `最多 ${TITLE_MAX} 個字` });
  if (/[,，"]/.test(name)) throw new TitleError('職稱名稱不能包含逗號或雙引號', 422, { name: '不能包含逗號或雙引號' });
  return name;
}

async function assertUnique(name: string, exceptId = '') {
  const dup = await one<{ id: string }>('SELECT id FROM sia_group_titles WHERE name = ? AND id <> ?', [name, exceptId]);
  if (dup) throw new TitleError(`職稱「${name}」已存在`, 409, { name: '此職稱已存在' });
}

export async function createTitle(raw: string, actor = 'admin'): Promise<GroupTitle[]> {
  await ensureDb();
  const name = cleanName(raw);
  await assertUnique(name);
  const max = await one<{ m: number | null }>('SELECT MAX(sort_order) AS m FROM sia_group_titles');
  const id = `GT-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  await batch([{ sql: 'INSERT INTO sia_group_titles (id, name, sort_order) VALUES (?,?,?)', args: [id, name, Number(max?.m ?? 0) + 10] }]);
  await audit(actor, 'group_title.create', id, name);
  return listTitles();
}

/** 修改名稱：已送出的團報名單中使用舊名稱的資料一併改成新名稱 */
export async function renameTitle(id: string, raw: string, actor = 'admin'): Promise<{ titles: GroupTitle[]; updated: number }> {
  await ensureDb();
  const cur = await one<{ name: string }>('SELECT name FROM sia_group_titles WHERE id = ?', [id]);
  if (!cur) throw new TitleError('找不到這個職稱', 404);
  const name = cleanName(raw);
  if (name === cur.name) return { titles: await listTitles(), updated: 0 };
  await assertUnique(name, id);
  const used = await one<{ c: number }>('SELECT COUNT(*) AS c FROM sia_group_members WHERE title = ?', [cur.name]);
  await batch([
    { sql: "UPDATE sia_group_titles SET name = ?, updated_at = datetime('now') WHERE id = ?", args: [name, id] },
    { sql: 'UPDATE sia_group_members SET title = ? WHERE title = ?', args: [name, cur.name] },
  ]);
  await audit(actor, 'group_title.update', id, `${cur.name} → ${name}`);
  return { titles: await listTitles(), updated: Number(used?.c ?? 0) };
}

/** 刪除：只從選項移除，已送出的團報名單資料保留原本的職稱 */
export async function deleteTitle(id: string, actor = 'admin'): Promise<GroupTitle[]> {
  await ensureDb();
  const cur = await one<{ name: string }>('SELECT name FROM sia_group_titles WHERE id = ?', [id]);
  if (!cur) throw new TitleError('找不到這個職稱', 404);
  const cnt = await one<{ c: number }>('SELECT COUNT(*) AS c FROM sia_group_titles');
  if (Number(cnt?.c ?? 0) <= 1) throw new TitleError('至少要保留 1 個職稱');
  await batch([{ sql: 'DELETE FROM sia_group_titles WHERE id = ?', args: [id] }]);
  await audit(actor, 'group_title.delete', id, cur.name);
  return listTitles();
}

/** 調整順序：依傳入的 id 順序重新編號 */
export async function reorderTitles(ids: string[], actor = 'admin'): Promise<GroupTitle[]> {
  await ensureDb();
  const cur = await all<{ id: string }>('SELECT id FROM sia_group_titles');
  const set = new Set(cur.map((r) => r.id));
  if (ids.length !== set.size || new Set(ids).size !== ids.length || ids.some((i) => !set.has(i))) throw new TitleError('職稱清單已被變更，請重新整理後再調整順序', 409);
  await batch(ids.map((id, i) => ({ sql: "UPDATE sia_group_titles SET sort_order = ?, updated_at = datetime('now') WHERE id = ?", args: [(i + 1) * 10, id] })));
  await audit(actor, 'group_title.reorder', '', ids.join(','));
  return listTitles();
}
