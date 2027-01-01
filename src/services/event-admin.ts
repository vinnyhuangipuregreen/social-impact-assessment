import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { audit, getSettings } from './settings';
import { cycleForEvent, getCycleMap } from './lifecycle';
import { canonicalEventId, getEvent, getEventSchema } from './events';
import { getTemplate } from './templates';
import { templateIdForType } from './question-sets';
import { isEventType, typeByLabelDb } from './event-type-store';
import { computeEvent, eventSroiHistory, getEventSroiInput, getSroiVersion } from './sroi';
import { enabledFor, normalize, resolveQuestion } from '@/lib/sroi-engine';
import { setId as questionSetId } from './question-sets';
import { isValidLineUserId } from '@/lib/line';
import { questionsFor } from '@/lib/scoring';
import { DEFAULT_LIFECYCLE } from '@/lib/lifecycle';
import { STAGES, type Answers, type Role, type Stage, type TemplateSchema } from '@/lib/types';
import { addDays, maskName, safeJson, shortId, taipeiMorningIso } from '@/lib/util';

export class EventAdminError extends Error {
  constructor(public code: string, message: string, public status = 422, public fields?: Record<string, string>) { super(message); }
}

export interface BranchOption { id: string; code: string; name: string; region: string }

export async function branchOptions(): Promise<BranchOption[]> {
  await ensureDb();
  return all<BranchOption>(
    `SELECT b.id, b.code, b.name, r.name AS region FROM sia_branches b JOIN sia_regions r ON r.id = b.region_id
     WHERE b.active = 1 ORDER BY r.code, b.code`);
}

export interface EventUpdate {
  branch_id: string; name: string; type: string; event_date: string; expected_count: number; budget: number;
  city: string; district: string; description: string; template_id: string;
}

/** 活動是否已有填答（已有填答時不可更換模板，避免題目與答案對不上） */
export async function responseCount(eventId: string): Promise<number> {
  const r = await one<{ n: number }>('SELECT COUNT(*) AS n FROM sia_responses WHERE event_id = ?', [eventId]);
  return Number(r?.n ?? 0);
}

export async function updateEvent(id: string, input: EventUpdate, actor = 'admin') {
  await ensureDb();
  id = (await canonicalEventId(id)) ?? id;
  const cur = await one<{ branch_id: string; name: string; type: string; event_date: string; expected_count: number; budget: number;
    city: string; district: string; description: string; template_id: string; scope: string }>(
    "SELECT branch_id, name, type, event_date, expected_count, budget, city, district, description, template_id, COALESCE(scope, 'branch') AS scope FROM sia_events WHERE id = ?", [id]);
  if (!cur) throw new EventAdminError('NOT_FOUND', '找不到活動', 404);
  const responses = await responseCount(id);

  // 問卷模板跟著活動類型走：改類型＝改用該類型的問卷；已有填答時不可改（題目要與已填答案一致）
  let snapshot: string | null = null;
  input = { ...input, template_id: cur.template_id };
  if (input.type !== cur.type) {
    if (!(await isEventType(input.type))) throw new EventAdminError('TYPE', '請選擇活動類型', 422, { type: '請選擇活動類型' });
    if (responses > 0) throw new EventAdminError('TYPE_LOCKED', '此活動已有填答，無法更換活動類型（問卷題目已鎖定）', 422, { type: '已有填答，活動類型已鎖定' });
    const tpl = await getTemplate((await templateIdForType(input.type)) ?? '');
    if (!tpl) throw new EventAdminError('TEMPLATE', '找不到此活動類型的問卷模板', 422, { type: '找不到問卷模板' });
    input = { ...input, template_id: tpl.id };
    snapshot = JSON.stringify(tpl.schema);
  }
  // 督導區活動沒有主辦分會
  if (cur.scope === 'region') input = { ...input, branch_id: cur.branch_id };
  else {
    const br = await one<{ id: string }>('SELECT id FROM sia_branches WHERE id = ?', [input.branch_id]);
    if (!br) throw new EventAdminError('BRANCH', '找不到分會', 422, { branch_id: '請選擇分會' });
  }

  await run(`UPDATE sia_events SET branch_id=?, name=?, type=?, event_date=?, expected_count=?, budget=?, location=?, city=?, district=?, description=?,
             template_id=?${snapshot ? ', template_snapshot=?' : ''} WHERE id = ?`,
    [input.branch_id, input.name, input.type, input.event_date, input.expected_count, input.budget, `${input.city}${input.district}`,
     input.city, input.district, input.description, input.template_id, ...(snapshot ? [snapshot] : []), id]);

  // 活動日期變更：依此活動的週期重新排程尚未發送的推播
  let rescheduled = 0;
  if (input.event_date !== cur.event_date) {
    const c = await cycleForEvent(id);
    const pend = await all<{ id: string; stage: Stage }>("SELECT id, stage FROM sia_notifications WHERE event_id = ? AND status = 'pending'", [id]);
    for (const n of pend) {
      await run('UPDATE sia_notifications SET scheduled_at = ? WHERE id = ?', [taipeiMorningIso(addDays(input.event_date, c.stages[n.stage].open ?? 0), c.remindHour), n.id]);
      rescheduled++;
    }
  }
  const labels: Record<string, string> = {
    branch_id: '分會', name: '名稱', type: '類型', event_date: '日期', expected_count: '預估人數', budget: '投入資源',
    city: '縣市', district: '地區', description: '活動內容', template_id: '模板',
  };
  const changed = (Object.keys(labels) as (keyof EventUpdate)[])
    .filter((k) => String(cur[k] ?? '') !== String(input[k] ?? ''))
    .map((k) => (k === 'description' ? labels[k] : `${labels[k]}：${cur[k]}→${input[k]}`));
  await audit(actor, 'event.update', id, changed.length ? changed.join('；') : '無變更');
  return { changed: changed.length, rescheduled };
}

/** 刪除活動：先完整封存（活動、填答、推播、週期紀錄），再刪除 */
export async function deleteEvent(id: string, confirmId: string, reason: string, actor = 'admin') {
  await ensureDb();
  id = (await canonicalEventId(id)) ?? id;
  if (confirmId.trim().toUpperCase() !== id.toUpperCase()) throw new EventAdminError('CONFIRM', '請輸入正確的活動代碼以確認刪除', 422, { confirm: '活動代碼不一致' });
  const ev = await one<Record<string, unknown>>('SELECT e.*, b.code AS branch_code FROM sia_events e LEFT JOIN sia_branches b ON b.id = e.branch_id WHERE e.id = ?', [id]);
  if (!ev) throw new EventAdminError('NOT_FOUND', '找不到活動', 404);
  const responses = await all('SELECT * FROM sia_responses WHERE event_id = ?', [id]);
  const notifications = await all('SELECT * FROM sia_notifications WHERE event_id = ?', [id]);
  const cycles = await all('SELECT * FROM sia_lifecycle_events WHERE event_id = ?', [id]);
  // 督導區活動：團報設定、團報主檔與名單一併封存
  const groupInfo = await all('SELECT * FROM sia_region_event_info WHERE event_id = ?', [id]);
  const groupRegs = await all('SELECT * FROM sia_group_regs WHERE event_id = ?', [id]);
  const groupMembers = await all('SELECT m.* FROM sia_group_members m JOIN sia_group_regs g ON g.id = m.reg_id WHERE g.event_id = ?', [id]);
  const sroiInputs = await all('SELECT * FROM sia_event_sroi WHERE event_id = ?', [id]);
  await run(`INSERT INTO sia_event_archive (id, event_id, event_name, branch_code, payload_json, responses, reason, deleted_by) VALUES (?,?,?,?,?,?,?,?)`,
    [shortId('AR', 10), id, String(ev.name), String(ev.branch_code ?? ''), JSON.stringify({ event: ev, responses, notifications, cycles, groupInfo, groupRegs, groupMembers, sroiInputs }),
     responses.length, reason.slice(0, 200), actor]);
  await run('DELETE FROM sia_notifications WHERE event_id = ?', [id]);
  await run('DELETE FROM sia_responses WHERE event_id = ?', [id]);
  await run('DELETE FROM sia_lifecycle_events WHERE event_id = ?', [id]);
  await run('DELETE FROM sia_group_members WHERE reg_id IN (SELECT id FROM sia_group_regs WHERE event_id = ?)', [id]);
  await run('DELETE FROM sia_group_regs WHERE event_id = ?', [id]);
  await run('DELETE FROM sia_region_event_info WHERE event_id = ?', [id]);
  await run('DELETE FROM sia_event_sroi WHERE event_id = ?', [id]);
  await run('DELETE FROM sia_events WHERE id = ?', [id]);
  await audit(actor, 'event.delete', id, `${ev.name}（已封存 ${responses.length} 份填答、${notifications.length} 筆推播）${reason ? `｜原因：${reason}` : ''}`);
  return { archived: true, responses: responses.length };
}

// ───────────────────────── 活動報表 ─────────────────────────

export type BindState = 'bound' | 'demo' | 'pending' | 'expired' | 'none';
export const BIND_LABEL: Record<BindState, string> = {
  bound: '已綁定 LINE', demo: '示範帳號（不可推播）', pending: '綁定碼待傳送', expired: '綁定碼已過期', none: '未綁定',
};

export interface ReportAnswer { id: string; label: string; type: string; value: string; dimension?: string; rules?: string[]; std?: string }
export interface ReportResponse { stage: Stage; role: Role; submitted_at: string; dims: Record<string, number>; answers: ReportAnswer[] }
export interface ReportParticipant {
  id: string; phone: string; name: string; is_fgs: boolean; supervisor_area: string; fgs_branch: string;
  bind: { state: BindState; code: string | null; created_at: string | null; expires_at: string | null; used_at: string | null };
  role: Role | null;
  responses: Partial<Record<Stage, ReportResponse>>;
  notify: Partial<Record<Stage, { status: string; scheduled_at: string; sent_at: string | null; error: string | null }>>;
}

function answerText(v: Answers[string] | undefined, unit?: string): string {
  if (v === undefined || v === null || v === '') return '—';
  if (Array.isArray(v)) return v.length ? v.join('、') : '—';
  return unit ? `${v} ${unit}` : String(v);
}

export async function getEventReport(id: string) {
  await ensureDb();
  const event = await getEvent(id);
  if (!event) return null;
  id = event.id;
  const schema: TemplateSchema = (await getEventSchema(id))!;
  const cycles = await getCycleMap();
  const cycle = cycles.get(Number(event.lifecycle_version ?? 0)) ?? DEFAULT_LIFECYCLE;
  const settings = await getSettings();
  const realLine = settings.notify_driver === 'line';

  const rows = await all<{ pid: string; phone_masked: string; name: string; is_fgs: number; supervisor_area: string; fgs_branch: string;
    line_user_id: string | null; stage: Stage; role: Role; answers_json: string; dim_scores_json: string; submitted_at: string }>(
    `SELECT p.id AS pid, p.phone_masked, p.name, p.is_fgs, p.supervisor_area, p.fgs_branch, p.line_user_id,
            r.stage, r.role, r.answers_json, r.dim_scores_json, r.submitted_at
     FROM sia_responses r JOIN sia_participants p ON p.id = r.participant_id
     WHERE r.event_id = ? ORDER BY r.submitted_at`, [id]);
  const ids = Array.from(new Set(rows.map((r) => r.pid)));
  const ph = ids.map(() => '?').join(',');
  const binds = ids.length
    ? await all<{ participant_id: string; code: string; created_at: string; expires_at: string; used_at: string | null; expired: number }>(
      `SELECT participant_id, code, created_at, expires_at, used_at, CASE WHEN expires_at < datetime('now') THEN 1 ELSE 0 END AS expired
       FROM sia_line_bindings WHERE participant_id IN (${ph}) ORDER BY created_at DESC`, ids)
    : [];
  const notes = ids.length
    ? await all<{ participant_id: string; stage: Stage; status: string; scheduled_at: string; sent_at: string | null; error: string | null }>(
      `SELECT participant_id, stage, status, scheduled_at, sent_at, error FROM sia_notifications WHERE event_id = ?`, [id])
    : [];

  // 問卷參數設定：每份填答的題目 → 成果指標與標準值
  const sroiVer = await getSroiVersion();
  const typeKey = (await typeByLabelDb(event.type))?.key ?? event.type;
  const sroiInput = await getEventSroiInput(id);
  const enabled = enabledFor(sroiVer.config, typeKey, sroiInput.disabled);
  const stdText = (v: number | null | undefined) => (v === undefined ? '' : v === null ? '排除' : String(Math.round(v * 10000) / 10000));

  const map = new Map<string, ReportParticipant>();
  for (const r of rows) {
    let p = map.get(r.pid);
    if (!p) {
      const b = binds.find((x) => x.participant_id === r.pid) ?? null;
      const lineOk = r.line_user_id ? (realLine ? isValidLineUserId(r.line_user_id) : true) : false;
      const state: BindState = lineOk ? 'bound'
        : r.line_user_id ? 'demo'
          : b && !b.used_at ? (Number(b.expired) === 1 ? 'expired' : 'pending') : 'none';
      p = {
        id: r.pid, phone: r.phone_masked, name: r.name ? maskName(r.name) : '', is_fgs: Number(r.is_fgs) === 1,
        supervisor_area: r.supervisor_area, fgs_branch: r.fgs_branch,
        bind: { state, code: b?.code ?? null, created_at: b?.created_at ?? null, expires_at: b?.expires_at ?? null, used_at: b?.used_at ?? null },
        role: null, responses: {}, notify: {},
      };
      map.set(r.pid, p);
    }
    const answers = safeJson<Answers>(r.answers_json, {});
    p.role = p.role ?? r.role;
    p.responses[r.stage] = {
      stage: r.stage, role: r.role, submitted_at: r.submitted_at, dims: safeJson<Record<string, number>>(r.dim_scores_json, {}),
      answers: questionsFor(schema, r.stage, r.role).map((q) => {
        const rq = resolveQuestion(sroiVer.config, questionSetId(typeKey, r.stage, r.role), { id: q.id, type: q.type, options: q.options, min: q.min, max: q.max }, enabled);
        const rules = rq.rules.filter((x) => x !== 'NONE' && enabled.includes(x));
        return { id: q.id, label: q.label, type: q.type, dimension: q.dimension, value: answerText(answers[q.id], q.unit),
          rules, std: rules.length ? stdText(normalize(rq, answers[q.id])) : undefined };
      }),
    };
  }
  for (const n of notes) {
    const p = map.get(n.participant_id);
    if (p) p.notify[n.stage] = { status: n.status, scheduled_at: n.scheduled_at, sent_at: n.sent_at, error: n.error };
  }
  const participants = Array.from(map.values());
  const stageSummary = Object.fromEntries(STAGES.map((s) => {
    const list = participants.filter((p) => p.responses[s]);
    const dimAvg: Record<string, number> = {};
    for (const d of schema.dimensions) {
      const vals = list.map((p) => p.responses[s]!.dims[d.key]).filter((v) => typeof v === 'number');
      if (vals.length) dimAvg[d.key] = vals.reduce((a, b) => a + b, 0) / vals.length;
    }
    return [s, { count: list.length, cadre: list.filter((p) => p.responses[s]!.role === 'cadre').length, dimAvg }];
  })) as Record<Stage, { count: number; cadre: number; dimAvg: Record<string, number> }>;
  const bindCount = Object.fromEntries((Object.keys(BIND_LABEL) as BindState[]).map((k) => [k, participants.filter((p) => p.bind.state === k).length])) as Record<BindState, number>;
  const [result, history] = await Promise.all([computeEvent({ id, name: event.name, type: event.type, budget: event.budget }), eventSroiHistory(id)]);
  const cfg = sroiVer.config;
  const sroi = {
    version: sroiVer.id, versionAt: sroiVer.created_at, result, input: sroiInput, history,
    global: cfg.global,
    indicators: cfg.indicators.map((i) => ({ id: i.id, name: i.name, unit: i.unit, method: i.method, treatment: i.treatment, price: i.price,
      deadweight: i.deadweight, attribution: i.attribution, displacement: i.displacement, dropoff: i.dropoff, rateStatus: i.rateStatus, system: !!i.system, description: i.description })),
    typeIndicators: cfg.types[typeKey]?.indicators ?? [],
  };
  return { event, schema, cycle, participants, stageSummary, bindCount, sroi };
}

export type EventReport = NonNullable<Awaited<ReturnType<typeof getEventReport>>>;
