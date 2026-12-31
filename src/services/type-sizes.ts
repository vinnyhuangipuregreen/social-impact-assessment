import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { NO_SHIRT } from '@/lib/group';
import { typeByKeyDb, typeByLabelDb, typeRows } from './event-type-store';

/** 活動服尺寸（後台「參數設定」→「活動服尺寸」，依活動類型設定尺寸與參考圖） */
export interface TypeSizes { key: string; label: string; sizes: string[]; has_image: boolean; configured: boolean; updated_at: string }

export class SizeError extends Error {
  constructor(message: string, public status = 422, public fields: Record<string, string> = {}) { super(message); }
}

type Row = { event_type: string; sizes_json: string; has_image: number; updated_at: string };
const parse = (j: string | undefined) => { try { const v = JSON.parse(j ?? '[]'); return Array.isArray(v) ? v.map(String) : []; } catch { return []; } };

async function rows(): Promise<Map<string, Row>> {
  try {
    const r = await all<Row>("SELECT event_type, sizes_json, CASE WHEN size_image <> '' THEN 1 ELSE 0 END AS has_image, updated_at FROM sia_type_sizes");
    return new Map(r.map((x) => [x.event_type, x]));
  } catch { return new Map(); }
}
const toSizes = (t: { key: string; label: string }, r?: Row): TypeSizes => {
  const sizes = parse(r?.sizes_json);
  return { key: t.key, label: t.label, sizes, has_image: Number(r?.has_image ?? 0) === 1, configured: sizes.length > 0, updated_at: r?.updated_at ?? '' };
};

/** 全部活動類型的尺寸設定（依活動類型順序） */
export async function listTypeSizes(): Promise<TypeSizes[]> {
  await ensureDb();
  const [types, m] = await Promise.all([typeRows(), rows()]);
  return types.map((t) => toSizes(t, m.get(t.key)));
}

/** 依活動類型名稱取得尺寸設定（督導區活動用） */
export async function sizesForType(label: string): Promise<TypeSizes | null> {
  await ensureDb();
  const t = await typeByLabelDb(label);
  if (!t) return null;
  return toSizes(t, (await rows()).get(t.key));
}

export async function getTypeSizeImage(key: string): Promise<{ data: Buffer; type: string } | null> {
  const r = await one<{ size_image: string; size_image_type: string }>('SELECT size_image, size_image_type FROM sia_type_sizes WHERE event_type = ?', [key]);
  if (!r?.size_image) return null;
  return { data: Buffer.from(r.size_image, 'base64'), type: r.size_image_type || 'image/jpeg' };
}

export async function saveTypeSizes(key: string, rawSizes: string[], image?: { data: string; type: string } | 'remove', actor = 'admin'): Promise<TypeSizes> {
  await ensureDb();
  const t = await typeByKeyDb(key);
  if (!t) throw new SizeError('找不到這個活動類型', 404);
  const sizes = [...new Set(rawSizes.map((s) => s.trim()).filter((s) => s && s !== NO_SHIRT))].slice(0, 30);
  if (!sizes.length) throw new SizeError('請至少設定一個活動服尺寸', 422, { sizes: '請至少設定一個活動服尺寸' });
  if (sizes.some((s) => s.length > 20 || /[,，"]/.test(s))) throw new SizeError('尺寸名稱最多 20 個字，且不能包含逗號或雙引號', 422, { sizes: '尺寸名稱最多 20 個字，且不能包含逗號或雙引號' });
  await run(`INSERT INTO sia_type_sizes (event_type, sizes_json, updated_at) VALUES (?, ?, datetime('now'))
             ON CONFLICT(event_type) DO UPDATE SET sizes_json = excluded.sizes_json, updated_at = excluded.updated_at`, [key, JSON.stringify(sizes)]);
  if (image === 'remove') await run(`UPDATE sia_type_sizes SET size_image = '', size_image_type = '' WHERE event_type = ?`, [key]);
  else if (image) await run('UPDATE sia_type_sizes SET size_image = ?, size_image_type = ? WHERE event_type = ?', [image.data, image.type, key]);
  await audit(actor, 'type_sizes.update', key, `${t.label}：${sizes.join('、')}${image === 'remove' ? '（移除參考圖）' : image ? '（更新參考圖）' : ''}`);
  return toSizes(t, (await rows()).get(key));
}
