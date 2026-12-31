import { all } from '@/adapters/db';
import { EVENT_TYPE_LIST } from '@/lib/event-types';

/** 活動類型（後台「參數設定」→「活動類型」維護）。資料表建立前（舊版升級途中）退回原本的 3 個類型 */
export interface EventTypeRow { key: string; label: string; template_id: string; base_key: string; sort_order: number; updated_at: string }

const FALLBACK: EventTypeRow[] = EVENT_TYPE_LIST.map((t, i) => ({ key: t.key, label: t.label, template_id: t.templateId, base_key: t.key, sort_order: (i + 1) * 10, updated_at: '' }));

export async function typeRows(): Promise<EventTypeRow[]> {
  try {
    const rows = await all<EventTypeRow>('SELECT key, label, template_id, base_key, sort_order, updated_at FROM sia_event_types ORDER BY sort_order, label');
    return rows.length ? rows : FALLBACK;
  } catch { return FALLBACK; }
}
export async function typeLabels(): Promise<string[]> { return (await typeRows()).map((t) => t.label); }
export async function typeByKeyDb(key: string) { return (await typeRows()).find((t) => t.key === key) ?? null; }
export async function typeByLabelDb(label: string) { return (await typeRows()).find((t) => t.label === label) ?? null; }
export async function isEventType(label: string) { return !!(await typeByLabelDb(label)); }
/** 依活動類型名稱取得對應的組合問卷模板代碼 */
export async function templateIdForType(label: string): Promise<string | null> { return (await typeByLabelDb(label))?.template_id ?? null; }
