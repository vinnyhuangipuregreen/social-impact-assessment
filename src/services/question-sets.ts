import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { DIMENSIONS } from '@/lib/default-template';
import { defaultQuestions } from '@/lib/question-sets';
import { CYCLE_LABEL, ROLE_OPTIONS, type EventTypeKey } from '@/lib/event-types';
import { typeByKeyDb, typeRows } from './event-type-store';
export { templateIdForType } from './event-type-store';
import { STAGES, type Question, type Role, type Stage, type TemplateSchema } from '@/lib/types';
import { safeJson } from '@/lib/util';

export interface QuestionSet {
  id: string; event_type: string; stage: Stage; role: Role; name: string; description: string;
  questions: Question[]; updated_by: string; updated_at: string;
}
interface Row { id: string; event_type: string; stage: Stage; role: Role; name: string; description: string; questions_json: string; updated_by: string; updated_at: string; default_json?: string | null; default_description?: string | null }

const toSet = ({ default_json: _d, default_description: _dd, ...r }: Row): QuestionSet => ({ ...r, questions: safeJson<Question[]>(r.questions_json, []) });
const roleLabel = (r: Role) => ROLE_OPTIONS.find((o) => o.role === r)!.label;
export const setId = (t: string, s: Stage, r: Role) => `QS-${t.toUpperCase()}-${s}-${r === 'cadre' ? 'C' : 'G'}`;
export const setName = (label: string, s: Stage, r: Role) => `${label}｜${CYCLE_LABEL[s]}｜${roleLabel(r)}`;

export async function listQuestionSets(): Promise<QuestionSet[]> {
  await ensureDb();
  const [rows, types] = await Promise.all([all<Row>('SELECT * FROM sia_question_sets'), typeRows()]);
  const keys = types.map((t) => t.key);
  const order = (r: Row) => (keys.includes(r.event_type) ? keys.indexOf(r.event_type) : 999) * 100 + STAGES.indexOf(r.stage) * 10 + (r.role === 'cadre' ? 1 : 0);
  return rows.sort((a, b) => order(a) - order(b)).map(toSet);
}

export async function getQuestionSet(id: string): Promise<QuestionSet | null> {
  await ensureDb();
  const r = await one<Row>('SELECT * FROM sia_question_sets WHERE id = ?', [id]);
  return r ? toSet(r) : null;
}

/** 依 8 份模板（4 週期 × 2 身分）組成活動類型的完整問卷，寫入 sia_templates 供建立活動時凍結快照 */
export async function syncTypeTemplate(type: string): Promise<void> {
  const row = await typeByKeyDb(type);
  if (!row) return;
  const t = { label: row.label, templateId: row.template_id };
  const sets = (await all<Row>('SELECT * FROM sia_question_sets WHERE event_type = ?', [type])).map(toSet);
  const pick = (s: Stage, r: Role) => sets.find((x) => x.stage === s && x.role === r)?.questions ?? [];
  const schema: TemplateSchema = {
    dimensions: DIMENSIONS,
    stages: Object.fromEntries(STAGES.map((s) => [s, { common: [] as Question[], general: pick(s, 'general'), cadre: pick(s, 'cadre') }])) as unknown as TemplateSchema['stages'],
  };
  const json = JSON.stringify(schema);
  const exists = await one<{ id: string }>('SELECT id FROM sia_templates WHERE id = ?', [t.templateId]);
  if (exists) {
    await run(`UPDATE sia_templates SET name = ?, schema_json = ?, event_type = ?, active = 1, updated_at = datetime('now') WHERE id = ?`,
      [t.label, json, type, t.templateId]);
  } else {
    await run(`INSERT INTO sia_templates (id, name, year, description, active, schema_json, event_type) VALUES (?,?,?,?,1,?,?)`,
      [t.templateId, t.label, new Date().getFullYear(), `${t.label} 專用問卷（基線、活動進行、3 個月、6 個月 × 一般參加者／佛光山幹部）`, json, type]);
  }
}

/** 建立 24 份預設模板（已存在的不覆蓋），並同步 3 個活動類型的組合問卷 */
export async function seedQuestionSets(): Promise<number> {
  let created = 0;
  for (const t of await typeRows()) {
    for (const s of STAGES) {
      for (const r of ['general', 'cadre'] as Role[]) {
        const id = setId(t.key, s, r);
        const has = await one<{ id: string }>('SELECT id FROM sia_question_sets WHERE id = ?', [id]);
        if (has) continue;
        const qs = JSON.stringify(defaultQuestions(t.base_key as EventTypeKey, s, r));
        await run(`INSERT INTO sia_question_sets (id, event_type, stage, role, name, questions_json, default_json, default_description) VALUES (?,?,?,?,?,?,?,'')`,
          [id, t.key, s, r, setName(t.label, s, r), qs, qs]);
        created++;
      }
    }
    await syncTypeTemplate(t.key);
  }
  return created;
}

export class QuestionSetError extends Error {
  constructor(public fields: Record<string, string>) { super('問卷內容有誤，請修正後再儲存'); }
}

function validate(qs: Question[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (qs.length === 0) e.questions = '至少需要一題';
  const seen = new Set<string>();
  qs.forEach((q, i) => {
    const p: string[] = [];
    if (!q.label?.trim()) p.push('請輸入題目文字');
    if (!/^[a-zA-Z0-9_]{2,40}$/.test(q.id ?? '')) p.push('題目代碼只能用英數字與底線（2～40 字）');
    else if (seen.has(q.id)) p.push(`題目代碼「${q.id}」重複`);
    seen.add(q.id);
    if ((q.type === 'single' || q.type === 'multi') && (!q.options || q.options.length < 2)) p.push('單選／多選至少需要 2 個選項');
    if (p.length) e[`q${i}`] = `第 ${i + 1} 題：${p.join('、')}`;
  });
  return e;
}

export async function updateQuestionSet(id: string, input: { description: string; questions: Question[] }, actor = 'admin') {
  await ensureDb();
  const cur = await getQuestionSet(id);
  if (!cur) throw new QuestionSetError({ id: '找不到這份模板' });
  const errs = validate(input.questions);
  if (Object.keys(errs).length) throw new QuestionSetError(errs);
  await run(`UPDATE sia_question_sets SET description = ?, questions_json = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?`,
    [input.description.slice(0, 300), JSON.stringify(input.questions), actor, id]);
  await syncTypeTemplate(cur.event_type);
  await audit(actor, 'question_set.update', id, `${cur.name}：${input.questions.length} 題`);
  return { ok: true };
}

/** 還原成預設版本（資料庫中記錄的已審核版本；沒有記錄時才用系統內建題目） */
export async function resetQuestionSet(id: string, actor = 'admin') {
  await ensureDb();
  const row = await one<Row>('SELECT * FROM sia_question_sets WHERE id = ?', [id]);
  if (!row) throw new QuestionSetError({ id: '找不到這份模板' });
  const cur = toSet(row);
  let json = row.default_json;
  if (!json) {
    const base = ((await typeByKeyDb(cur.event_type))?.base_key ?? cur.event_type) as EventTypeKey;
    json = JSON.stringify(defaultQuestions(base, cur.stage, cur.role));
  }
  await run(`UPDATE sia_question_sets SET questions_json = ?, description = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?`,
    [json, row.default_description ?? cur.description, actor, id]);
  await syncTypeTemplate(cur.event_type);
  await audit(actor, 'question_set.reset', id, `${cur.name}：還原預設版本`);
  return { ok: true };
}


