/**
 * 問卷參數設定（SROI）服務：版本化設定、活動即時重算、變更影響分析與歷程
 */
import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit } from './settings';
import { typeRows } from './event-type-store';
import { setId as questionSetId } from './question-sets';
import { defaultSroiConfig, defaultTypeSetting } from './sroi-defaults';
import { questionsFor } from '@/lib/scoring';
import { computeEventSroi, enabledFor, resolveQuestion, type EngineEvent, type EventSroiResult } from '@/lib/sroi-engine';
import {
  DEFAULT_INDICATORS, GLOBAL_FIELDS, RATE_FIELDS,
  type QuestionMapping, type SroiConfig, type SroiIndicator, type SroiMethod,
} from '@/lib/sroi-config';
import { STAGES, type Answers, type Question, type Role, type Stage, type TemplateSchema } from '@/lib/types';
import { safeJson } from '@/lib/util';
import { DEFAULT_TEMPLATE_SCHEMA } from '@/lib/default-template';

export interface SroiVersion { id: number; config: SroiConfig; actor: string; reason: string; created_at: string }
export interface SroiChange { area: 'global' | 'indicator' | 'type' | 'mapping'; target: string; label: string; field: string; before: unknown; after: unknown }
export interface AffectedTemplate { setId: string; name: string; eventType: string; questions: { qid: string; label: string; before: string; after: string }[] }
export interface AffectedEvent {
  id: string; name: string; type: string; scope: string;
  before: { v1: number; pv: number; sroi1: number | null; sroiForecast: number | null };
  after: { v1: number; pv: number; sroi1: number | null; sroiForecast: number | null };
}
export interface SroiAffected { templates: AffectedTemplate[]; events: AffectedEvent[] }
export interface SroiVersionRow { id: number; actor: string; reason: string; created_at: string; changes: SroiChange[]; affected: SroiAffected }

export class SroiConfigError extends Error {
  constructor(public fields: Record<string, string>) { super('問卷參數設定有誤，請修正後再儲存'); }
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** 補齊設定：新增的活動類型、系統新增的預設指標 */
async function complete(cfg: SroiConfig): Promise<SroiConfig> {
  const c = clone(cfg);
  for (const t of await typeRows()) if (!c.types[t.key]) c.types[t.key] = defaultTypeSetting(t.base_key || t.key);
  const ids = new Set(c.indicators.map((i) => i.id));
  for (const d of DEFAULT_INDICATORS) if (!ids.has(d.id)) c.indicators.push(clone(d));
  c.mappings ??= {};
  return c;
}

export async function getSroiVersion(): Promise<SroiVersion> {
  await ensureDb();
  let r = await one<{ id: number; config_json: string; actor: string; reason: string; created_at: string }>(
    'SELECT id, config_json, actor, reason, created_at FROM sia_sroi_versions ORDER BY id DESC LIMIT 1');
  if (!r) {
    const types = await typeRows();
    await run(`INSERT INTO sia_sroi_versions (config_json, actor, reason) VALUES (?, 'system', '初始設定')`, [JSON.stringify(defaultSroiConfig(types))]);
    r = await one('SELECT id, config_json, actor, reason, created_at FROM sia_sroi_versions ORDER BY id DESC LIMIT 1');
  }
  const cfg = safeJson<SroiConfig>(r!.config_json, defaultSroiConfig(await typeRows()));
  return { id: Number(r!.id), config: await complete(cfg), actor: r!.actor, reason: r!.reason, created_at: r!.created_at };
}
export async function getSroiConfig(): Promise<SroiConfig> { return (await getSroiVersion()).config; }

const normAffected = (s: string): SroiAffected => { const a = safeJson<Partial<SroiAffected>>(s, {}); return { templates: a.templates ?? [], events: a.events ?? [] }; };

export async function listSroiVersions(limit = 100): Promise<SroiVersionRow[]> {
  await ensureDb();
  const rows = await all<{ id: number; actor: string; reason: string; created_at: string; changes_json: string; affected_json: string }>(
    'SELECT id, actor, reason, created_at, changes_json, affected_json FROM sia_sroi_versions ORDER BY id DESC LIMIT ?', [limit]);
  return rows.map((r) => ({
    id: Number(r.id), actor: r.actor, reason: r.reason, created_at: r.created_at,
    changes: safeJson<SroiChange[]>(r.changes_json, []), affected: normAffected(r.affected_json),
  }));
}

/** 此活動受哪些設定版本影響（變更歷程） */
export async function eventSroiHistory(eventId: string) {
  const rows = await all<{ id: number; actor: string; reason: string; created_at: string; affected_json: string }>(
    `SELECT id, actor, reason, created_at, affected_json FROM sia_sroi_versions WHERE affected_json LIKE ? ORDER BY id DESC LIMIT 30`, [`%"id":"${eventId}"%`]);
  return rows.map((r) => {
    const ev = normAffected(r.affected_json).events.find((e) => e.id === eventId);
    return { id: Number(r.id), actor: r.actor, reason: r.reason, created_at: r.created_at, before: ev?.before ?? null, after: ev?.after ?? null };
  });
}

// ───────────────────────── 活動 SROI 填報 ─────────────────────────

export interface EventSroiInput { actual_count: number | null; extra_cadre_hours: number; manual: Record<string, number | null>; disabled: string[]; updated_by: string; updated_at: string | null }

export async function getEventSroiInput(eventId: string): Promise<EventSroiInput> {
  await ensureDb();
  const r = await one<{ actual_count: number | null; extra_cadre_hours: number; manual_json: string; disabled_json: string; updated_by: string; updated_at: string }>(
    'SELECT * FROM sia_event_sroi WHERE event_id = ?', [eventId]);
  return {
    actual_count: r?.actual_count === null || r?.actual_count === undefined ? null : Number(r.actual_count),
    extra_cadre_hours: Number(r?.extra_cadre_hours ?? 0), manual: safeJson(r?.manual_json, {}), disabled: safeJson(r?.disabled_json, []),
    updated_by: r?.updated_by ?? '', updated_at: r?.updated_at ?? null,
  };
}

export async function saveEventSroiInput(eventId: string, input: { actual_count: number | null; extra_cadre_hours: number; manual: Record<string, number | null>; disabled: string[] }, actor: string) {
  const before = await getEventSroiInput(eventId);
  const cfg = await getSroiConfig();
  const manualIds = new Set(cfg.indicators.filter((i) => i.method === 'manual').map((i) => i.id));
  const manual = Object.fromEntries(Object.entries(input.manual).filter(([k]) => manualIds.has(k)));
  const valid = new Set(cfg.indicators.filter((i) => !i.system).map((i) => i.id));
  const disabled = input.disabled.filter((d) => valid.has(d));
  await run(`INSERT INTO sia_event_sroi (event_id, actual_count, extra_cadre_hours, manual_json, disabled_json, updated_by, updated_at)
    VALUES (?,?,?,?,?,?,datetime('now'))
    ON CONFLICT(event_id) DO UPDATE SET actual_count = excluded.actual_count, extra_cadre_hours = excluded.extra_cadre_hours,
      manual_json = excluded.manual_json, disabled_json = excluded.disabled_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  [eventId, input.actual_count, input.extra_cadre_hours, JSON.stringify(manual), JSON.stringify(disabled), actor]);
  const diff: string[] = [];
  if (before.actual_count !== input.actual_count) diff.push(`實際參加人數 ${before.actual_count ?? '未填'} → ${input.actual_count ?? '未填'}`);
  if (before.extra_cadre_hours !== input.extra_cadre_hours) diff.push(`補登幹部時數 ${before.extra_cadre_hours} → ${input.extra_cadre_hours}`);
  for (const k of new Set([...Object.keys(before.manual), ...Object.keys(manual)])) {
    if ((before.manual[k] ?? null) !== (manual[k] ?? null)) diff.push(`${k} ${before.manual[k] ?? '未填'} → ${manual[k] ?? '未填'}`);
  }
  if (JSON.stringify([...before.disabled].sort()) !== JSON.stringify([...disabled].sort())) diff.push(`取消成果 ${before.disabled.join('、') || '無'} → ${disabled.join('、') || '無'}`);
  await audit(actor, 'event.sroi_input', eventId, diff.join('；') || '無變更');
  return getEventSroiInput(eventId);
}

// ───────────────────────── 活動即時重算 ─────────────────────────

interface EvLite { id: string; name?: string; type: string; budget: number; scope?: string }

const toEngineQ = (q: Question) => ({ id: q.id, label: q.label, type: q.type, options: q.options, min: q.min, max: q.max });

export async function computeEvents(events: EvLite[], cfgIn?: SroiConfig): Promise<Map<string, EventSroiResult>> {
  await ensureDb();
  const out = new Map<string, EventSroiResult>();
  if (!events.length) return out;
  const cfg = cfgIn ?? (await getSroiConfig());
  const types = await typeRows();
  const keyOfLabel = new Map(types.map((t) => [t.label, t.key]));
  const ids = events.map((e) => e.id);
  const ph = ids.map(() => '?').join(',');
  const [snaps, resps, inputs] = await Promise.all([
    all<{ id: string; template_snapshot: string }>(`SELECT id, template_snapshot FROM sia_events WHERE id IN (${ph})`, ids),
    all<{ event_id: string; participant_id: string; stage: Stage; role: Role; answers_json: string }>(
      `SELECT event_id, participant_id, stage, role, answers_json FROM sia_responses WHERE event_id IN (${ph})`, ids),
    all<{ event_id: string; actual_count: number | null; extra_cadre_hours: number; manual_json: string; disabled_json: string }>(
      `SELECT * FROM sia_event_sroi WHERE event_id IN (${ph})`, ids),
  ]);
  const snapBy = new Map(snaps.map((s) => [s.id, safeJson<TemplateSchema>(s.template_snapshot, DEFAULT_TEMPLATE_SCHEMA)]));
  const respBy = new Map<string, EngineEvent['responses']>();
  for (const r of resps) {
    const l = respBy.get(r.event_id) ?? [];
    l.push({ pid: r.participant_id, stage: r.stage, role: r.role, answers: safeJson<Answers>(r.answers_json, {}) });
    respBy.set(r.event_id, l);
  }
  const inBy = new Map(inputs.map((i) => [i.event_id, i]));
  for (const e of events) {
    const schema = snapBy.get(e.id) ?? DEFAULT_TEMPLATE_SCHEMA;
    const typeKey = keyOfLabel.get(e.type) ?? e.type;
    const inp = inBy.get(e.id);
    const qcache = new Map<string, ReturnType<typeof toEngineQ>[]>();
    const engine: EngineEvent = {
      id: e.id, typeKey, budget: Number(e.budget) || 0,
      actualCount: inp?.actual_count === null || inp?.actual_count === undefined ? null : Number(inp.actual_count),
      extraCadreHours: Number(inp?.extra_cadre_hours ?? 0),
      manual: safeJson(inp?.manual_json, {}), disabled: safeJson(inp?.disabled_json, []),
      questions: (st, role) => {
        const k = `${st}-${role}`;
        if (!qcache.has(k)) qcache.set(k, questionsFor(schema, st, role).map(toEngineQ));
        return qcache.get(k)!;
      },
      setId: (st, role) => questionSetId(typeKey, st, role),
      responses: respBy.get(e.id) ?? [],
    };
    out.set(e.id, computeEventSroi(engine, cfg));
  }
  return out;
}

export async function computeEvent(ev: EvLite): Promise<EventSroiResult> {
  return (await computeEvents([ev])).get(ev.id)!;
}

// ───────────────────────── 驗證、比較與儲存 ─────────────────────────

export function validateConfig(c: SroiConfig): Record<string, string> {
  const e: Record<string, string> = {};
  const seen = new Set<string>();
  for (const f of GLOBAL_FIELDS) {
    const v = Number(c.global[f.key]);
    if (!Number.isFinite(v) || v < f.min || v > f.max) e[`global.${f.key}`] = `${f.label}須介於 ${f.min}～${f.max}`;
  }
  for (const k of ['webMin', 'webMax', 'reportMin', 'reportMax'] as const) if (!(Number(c.global[k]) >= 0)) e[`global.${k}`] = '門檻人數須為 0 以上';
  for (const k of ['webRatio', 'reportRatio'] as const) if (!(Number(c.global[k]) >= 0 && Number(c.global[k]) <= 100)) e[`global.${k}`] = '門檻比例須介於 0%～100%';
  c.indicators.forEach((i, n) => {
    const p = `ind.${i.id || n}`;
    if (!/^[A-Z][A-Z0-9_]{0,11}$/.test(i.id ?? '')) e[`${p}.id`] = '編號限大寫英文、數字與底線（12 字以內）';
    else if (seen.has(i.id)) e[`${p}.id`] = `編號「${i.id}」重複`;
    seen.add(i.id);
    if (!i.name?.trim()) e[`${p}.name`] = '請輸入成果名稱';
    if (!i.unit?.trim()) e[`${p}.unit`] = '請輸入單位';
    for (const r of RATE_FIELDS) {
      const v = i[r.key];
      if (v !== null && v !== undefined && (!Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 100)) e[`${p}.${r.key}`] = `${r.label}只接受 0%～100%`;
    }
    if (i.treatment === 'value') {
      if (!(Number(i.price) > 0)) e[`${p}.price`] = '計價指標的單價須大於 0';
      if (!i.proxy?.trim()) e[`${p}.proxy`] = '請填代理變數';
      if (!i.sourceOrg?.trim()) e[`${p}.sourceOrg`] = '請填單價原始出處';
      if (i.method !== 'score' && i.method !== 'hours') e[`${p}.method`] = '計價指標的運算方式須為「量表進退步人數」或「義工時數差」';
    }
    if (i.system && !i.active) e[`${p}.active`] = '系統指標不可停用';
  });
  const ids = new Set(c.indicators.map((i) => i.id));
  for (const [k, t] of Object.entries(c.types)) {
    if (!(Number.isInteger(Number(t.capYears)) && t.capYears >= 1 && t.capYears <= 10)) e[`type.${k}.capYears`] = '效益年限上限須為 1～10 年';
    for (const id of t.indicators) if (!ids.has(id)) e[`type.${k}.indicators`] = `找不到成果指標「${id}」`;
  }
  for (const [sid, qs] of Object.entries(c.mappings)) {
    for (const [qid, m] of Object.entries(qs)) {
      for (const r of m.rules) if (!ids.has(r)) e[`map.${sid}.${qid}`] = `${sid} ${qid}：找不到成果指標「${r}」`;
      for (const [o, v] of Object.entries(m.values ?? {})) if (v !== null && !Number.isFinite(Number(v))) e[`map.${sid}.${qid}`] = `${sid} ${qid}：選項「${o}」的標準值須為數字或「排除」`;
    }
  }
  return e;
}

const fmt = (v: unknown) => (v === null || v === undefined || v === '' ? '（空白）' : Array.isArray(v) ? v.join('、') : typeof v === 'object' ? JSON.stringify(v) : String(v));
const IND_FIELDS: { key: keyof SroiIndicator; label: string }[] = [
  { key: 'name', label: '成果名稱' }, { key: 'method', label: '運算方式' }, { key: 'treatment', label: '處理方式' }, { key: 'unit', label: '單位' },
  { key: 'description', label: '處理與彙總說明' }, { key: 'price', label: '單價' }, { key: 'proxy', label: '代理變數' }, { key: 'sourceOrg', label: '單價出處' },
  { key: 'sourceUrl', label: '出處網址' }, { key: 'rateSource', label: '折減率出處' }, { key: 'deadweight', label: '無謂損失' }, { key: 'attribution', label: '歸因於他人' },
  { key: 'displacement', label: '替代效果' }, { key: 'dropoff', label: '年衰減' }, { key: 'rateStatus', label: '折減率狀態' }, { key: 'active', label: '啟用' },
];
const mapText = (m?: QuestionMapping) => (m ? `${m.rules.join('＋')}${m.values ? `｛${Object.entries(m.values).map(([o, v]) => `${o}=${v ?? '排除'}`).join('；')}｝` : ''}` : '（依題目代碼推斷）');

export function diffConfig(a: SroiConfig, b: SroiConfig): SroiChange[] {
  const out: SroiChange[] = [];
  const gl = new Map<string, string>(GLOBAL_FIELDS.map((f) => [f.key, f.label]));
  for (const k of new Set([...Object.keys(a.global), ...Object.keys(b.global)]) as Set<keyof SroiConfig['global']>) {
    if (JSON.stringify(a.global[k]) !== JSON.stringify(b.global[k])) out.push({ area: 'global', target: k, label: gl.get(k) ?? k, field: k, before: a.global[k], after: b.global[k] });
  }
  const ai = new Map(a.indicators.map((i) => [i.id, i]));
  for (const i of b.indicators) {
    const o = ai.get(i.id);
    if (!o) { out.push({ area: 'indicator', target: i.id, label: `${i.id} ${i.name}`, field: 'create', before: null, after: '新增' }); continue; }
    for (const f of IND_FIELDS) if (JSON.stringify(o[f.key] ?? null) !== JSON.stringify(i[f.key] ?? null)) out.push({ area: 'indicator', target: i.id, label: `${i.id} ${i.name}`, field: f.label, before: o[f.key] ?? null, after: i[f.key] ?? null });
  }
  for (const [k, t] of Object.entries(b.types)) {
    const o = a.types[k];
    if (!o) continue;
    if (o.capYears !== t.capYears) out.push({ area: 'type', target: k, label: k, field: '效益年限上限', before: o.capYears, after: t.capYears });
    const add = t.indicators.filter((x) => !o.indicators.includes(x)), rm = o.indicators.filter((x) => !t.indicators.includes(x));
    if (add.length || rm.length) out.push({ area: 'type', target: k, label: k, field: '勾選成果', before: o.indicators, after: t.indicators });
  }
  for (const sid of new Set([...Object.keys(a.mappings), ...Object.keys(b.mappings)])) {
    const am = a.mappings[sid] ?? {}, bm = b.mappings[sid] ?? {};
    for (const qid of new Set([...Object.keys(am), ...Object.keys(bm)])) {
      if (JSON.stringify(am[qid] ?? null) !== JSON.stringify(bm[qid] ?? null)) out.push({ area: 'mapping', target: `${sid}/${qid}`, label: `${sid} ${qid}`, field: '題目對應', before: mapText(am[qid]), after: mapText(bm[qid]) });
    }
  }
  return out;
}

/** 全域係數影響哪些運算方式 */
const GLOBAL_METHODS: Record<string, SroiMethod[]> = {
  improveThreshold: ['score', 'rise'], volMonths: ['hours'], vegWeeks: ['days'], mealsPerDay: ['days'], co2KgPerVegDay: ['days'],
  cadreWage: ['cost'], negativeMinYears: ['score', 'hours'], missingDuration: ['duration', 'score', 'hours'], discountRate: ['score', 'hours'],
};

async function affectedTemplates(changes: SroiChange[], a: SroiConfig, b: SroiConfig): Promise<AffectedTemplate[]> {
  const changedInd = new Set<string>();
  const changedTypes = new Map<string, Set<string>>();
  const changedMap = new Set<string>();
  for (const c of changes) {
    if (c.area === 'indicator') changedInd.add(c.target);
    if (c.area === 'global') for (const m of GLOBAL_METHODS[c.target] ?? []) for (const i of b.indicators) if (i.method === m) changedInd.add(i.id);
    if (c.area === 'type') {
      const s = changedTypes.get(c.target) ?? new Set<string>();
      if (c.field === '效益年限上限') { s.add('YEAR'); for (const i of b.indicators) if (i.treatment === 'value') s.add(i.id); }
      else { const bf = c.before as string[], af = c.after as string[]; for (const x of [...bf.filter((y) => !af.includes(y)), ...af.filter((y) => !bf.includes(y))]) s.add(x); }
      changedTypes.set(c.target, s);
    }
    if (c.area === 'mapping') changedMap.add(c.target);
  }
  if (!changedInd.size && !changedTypes.size && !changedMap.size) return [];
  const sets = await all<{ id: string; event_type: string; stage: Stage; role: Role; name: string; questions_json: string }>('SELECT id, event_type, stage, role, name, questions_json FROM sia_question_sets');
  const order = (s: { event_type: string; stage: Stage; role: Role }) => `${s.event_type}-${STAGES.indexOf(s.stage)}-${s.role === 'cadre' ? 1 : 0}`;
  sets.sort((x, y) => order(x).localeCompare(order(y)));
  const res: AffectedTemplate[] = [];
  for (const s of sets) {
    const enA = enabledFor(a, s.event_type), enB = enabledFor(b, s.event_type);
    const typeSet = changedTypes.get(s.event_type);
    const qs: AffectedTemplate['questions'] = [];
    for (const q of safeJson<Question[]>(s.questions_json, [])) {
      const ra = resolveQuestion(a, s.id, toEngineQ(q), enA), rb = resolveQuestion(b, s.id, toEngineQ(q), enB);
      const rules = new Set([...ra.rules, ...rb.rules]);
      const hit = changedMap.has(`${s.id}/${q.id}`) || [...rules].some((r) => changedInd.has(r) || typeSet?.has(r));
      if (!hit || (rules.size === 1 && rules.has('NONE'))) continue;
      qs.push({ qid: q.id, label: q.label, before: mapText({ rules: ra.rules, values: ra.values }), after: mapText({ rules: rb.rules, values: rb.values }) });
    }
    if (qs.length) res.push({ setId: s.id, name: s.name, eventType: s.event_type, questions: qs });
  }
  return res;
}

async function allEvents(): Promise<(EvLite & { name: string; scope: string })[]> {
  return all<EvLite & { name: string; scope: string }>(`SELECT id, name, type, budget, COALESCE(scope, 'branch') AS scope FROM sia_events ORDER BY event_date DESC, id DESC`);
}

const brief = (r?: EventSroiResult) => ({ v1: r?.v1 ?? 0, pv: r?.pv ?? 0, sroi1: r?.sroi1 ?? null, sroiForecast: r?.sroiForecast ?? null });
const sig = (r?: EventSroiResult) => JSON.stringify(r ? { y: r.yearTotals, i: r.indicators, inv: r.investment } : null);

export async function previewConfig(next: SroiConfig): Promise<{ changes: SroiChange[]; affected: SroiAffected; errors: Record<string, string> }> {
  const cur = await getSroiConfig();
  const nx = await complete(next);
  const errors = validateConfig(nx);
  const changes = diffConfig(cur, nx);
  if (!changes.length) return { changes, affected: { templates: [], events: [] }, errors };
  const evs = await allEvents();
  const [before, after] = await Promise.all([computeEvents(evs, cur), computeEvents(evs, nx)]);
  const events: AffectedEvent[] = evs.filter((e) => sig(before.get(e.id)) !== sig(after.get(e.id)))
    .map((e) => ({ id: e.id, name: e.name, type: e.type, scope: e.scope, before: brief(before.get(e.id)), after: brief(after.get(e.id)) }));
  return { changes, affected: { templates: await affectedTemplates(changes, cur, nx), events }, errors };
}

export async function saveConfig(next: SroiConfig, actor: string, reason: string) {
  const { changes, affected, errors } = await previewConfig(next);
  if (Object.keys(errors).length) throw new SroiConfigError(errors);
  if (!changes.length) return { saved: false as const, version: (await getSroiVersion()).id };
  if (!reason.trim()) throw new SroiConfigError({ reason: '請填寫變更原因' });
  await run('INSERT INTO sia_sroi_versions (config_json, actor, reason, changes_json, affected_json) VALUES (?,?,?,?,?)',
    [JSON.stringify(await complete(next)), actor, reason.trim().slice(0, 300), JSON.stringify(changes), JSON.stringify(affected)]);
  const v = await getSroiVersion();
  await audit(actor, 'sroi.config', `v${v.id}`, `${reason.trim()}｜${changes.length} 項變更、${affected.templates.length} 份問卷模板、${affected.events.length} 場活動重算`);
  return { saved: true as const, version: v.id, changes: changes.length, templates: affected.templates.length, events: affected.events.length };
}

/** 問卷模板清單（題目對應介面用） */
export async function mappingTemplates() {
  await ensureDb();
  const rows = await all<{ id: string; event_type: string; stage: Stage; role: Role; name: string; questions_json: string }>(
    'SELECT id, event_type, stage, role, name, questions_json FROM sia_question_sets');
  return rows.map((r) => ({ id: r.id, event_type: r.event_type, stage: r.stage, role: r.role, name: r.name, questions: safeJson<Question[]>(r.questions_json, []).map(toEngineQ) }));
}
