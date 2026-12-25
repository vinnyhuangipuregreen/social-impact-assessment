import { one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { canonicalEventId, getEvent, getEventSchema } from './events';
import { scheduleFollowups, markAnswered, requeueAfterBind, pushNextStage } from './notifications';
import { audit, getSettings } from './settings';
import { BIND_PREFIX, isValidLineUserId, lineOaMessageUrl } from '@/lib/line';
import { hashPhone } from '@/lib/security';
import { computeDimScores, questionsFor, validateAnswers } from '@/lib/scoring';
import type { Answers, Role, Stage } from '@/lib/types';
import { STAGES } from '@/lib/types';
import { maskPhone, normalizePhone, shortId } from '@/lib/util';
import { signSession, verifySession } from '@/lib/session';

export class SurveyError extends Error {
  constructor(public code: string, message: string, public status = 400, public fields?: Record<string, string>) { super(message); }
}

export async function getSurveyForm(eventId: string, stage: Stage) {
  await ensureDb();
  const ev = await getEvent(eventId);
  if (!ev) return null;
  const schema = await getEventSchema(eventId);
  if (!schema) return null;
  return {
    event: { id: ev.id, name: ev.name, type: ev.type, event_date: ev.event_date, location: ev.location, branch_name: ev.branch_name ?? '', branch_code: ev.branch_code ?? '', region_name: ev.region_name ?? '', scope: ev.scope ?? 'branch' },
    status: ev.stages[stage],
    schema: { dimensions: schema.dimensions, stage: schema.stages[stage] },
  };
}

/** 是否已綁定「可實際推播」的 LINE：正式 LINE 模式只認真實 userId（排除示範假 ID） */
async function isLineBound(lineUserId: string | null): Promise<boolean> {
  if (!lineUserId) return false;
  const settings = await getSettings();
  return settings.notify_driver === 'line' ? isValidLineUserId(lineUserId) : true;
}

export async function lookupParticipant(eventId: string, stage: Stage, rawPhone: string) {
  await ensureDb();
  eventId = (await canonicalEventId(eventId)) ?? eventId;
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new SurveyError('INVALID_PHONE', '手機號碼格式不正確，請輸入 09 開頭的 10 碼號碼');
  const p = await one<{ id: string; is_fgs: number; line_user_id: string | null }>('SELECT id, is_fgs, line_user_id FROM sia_participants WHERE phone_hash = ?', [hashPhone(phone)]);
  if (!p) return { known: false, masked: maskPhone(phone), role: null, roleFrom: null, hasBaseline: false, alreadySubmitted: false };
  return lookupKnown(eventId, stage, p, maskPhone(phone));
}

/** LINE 推播連結的邀請憑證：驗證後回傳此參加者的遮罩手機與身分（憑證無效時回傳 null，改走一般輸入手機流程） */
export async function verifyInvite(eventId: string, stage: Stage, token: string | undefined | null) {
  const inv = await verifySession(token, 'invite');
  if (!inv) return null;
  await ensureDb();
  const ev = (await canonicalEventId(eventId)) ?? eventId;
  const invEv = (await canonicalEventId(inv.ev)) ?? inv.ev;
  if (invEv !== ev || inv.stage !== stage) return null;
  return { participantId: inv.sub, eventId: ev };
}

export async function lookupByInvite(eventId: string, stage: Stage, token: string | undefined | null) {
  const v = await verifyInvite(eventId, stage, token);
  if (!v) return null;
  const p = await one<{ id: string; is_fgs: number; line_user_id: string | null; phone_masked: string }>('SELECT id, is_fgs, line_user_id, phone_masked FROM sia_participants WHERE id = ?', [v.participantId]);
  if (!p) return null;
  return lookupKnown(v.eventId, stage, p, p.phone_masked);
}

async function lookupKnown(eventId: string, stage: Stage, p: { id: string; is_fgs: number; line_user_id: string | null }, masked: string) {
  const base = await one<{ role: Role }>(`SELECT role FROM sia_responses WHERE event_id=? AND participant_id=? AND stage='T0'`, [eventId, p.id]);
  // 預設身分：依「前一個已填寫的階段」帶入（例如 T2 參考 T1；T1 沒填則往前找 T0）
  const earlier = STAGES.slice(0, STAGES.indexOf(stage));
  const prev = earlier.length
    ? await one<{ role: Role; stage: Stage }>(
      `SELECT role, stage FROM sia_responses WHERE event_id=? AND participant_id=? AND stage IN (${earlier.map(() => '?').join(',')})
       ORDER BY stage DESC LIMIT 1`, [eventId, p.id, ...earlier])
    : null;
  const done = await one<{ id: string }>('SELECT id FROM sia_responses WHERE event_id=? AND participant_id=? AND stage=?', [eventId, p.id, stage]);
  const result = { known: true, masked, role: prev?.role ?? null, roleFrom: prev?.stage ?? null, hasBaseline: !!base, alreadySubmitted: !!done, isFgs: Number(p.is_fgs) === 1 };
  if (!done) return result;
  // 已填寫過：仍可補綁 LINE。只核發短效綁定憑證，且已綁定者不再核發，避免他人改綁
  const lineBound = await isLineBound(p.line_user_id);
  const token = lineBound ? '' : await signSession({ kind: 'participant', sub: p.id, exp: Date.now() + 30 * 60_000 });
  return { ...result, lineBound, token };
}

export interface SubmitInput {
  phone: string; invite?: string; changeIdentity?: boolean; name: string; role: Role; is_fgs: boolean; supervisor_area: string; fgs_branch: string; answers: Answers;
}

export async function submitSurvey(eventId: string, stage: Stage, input: SubmitInput) {
  await ensureDb();
  const ev = await getEvent(eventId);
  if (!ev) throw new SurveyError('NOT_FOUND', '找不到這個活動', 404);
  eventId = ev.id; // 舊代碼統一轉為新代碼
  const st = ev.stages[stage];
  if (st.state === 'locked') throw new SurveyError('LOCKED', `此問卷將於 ${st.opensOn} 開放填寫`, 423);
  if (st.state === 'closed') throw new SurveyError('CLOSED', '此問卷已截止，感謝您的關心', 410);

  // LINE 推播連結帶入的邀請憑證：直接以憑證辨識參加者（T1～T3）
  const change = !!input.changeIdentity && !!input.invite && stage !== 'T0';
  const inv = input.invite && stage !== 'T0' && (!input.phone || change) ? await verifyInvite(eventId, stage, input.invite) : null;
  if (input.invite && !inv && (!input.phone || change)) throw new SurveyError('INVITE_EXPIRED', '連結已過期，請輸入手機號碼後再送出', 400, { phone: '請輸入 09 開頭的 10 碼手機號碼' });
  const phone = inv && !change ? '' : normalizePhone(input.phone);
  if ((!inv || change) && !phone) throw new SurveyError('INVALID_PHONE', '手機號碼格式不正確', 400, { phone: '請輸入 09 開頭的 10 碼手機號碼' });
  const schema = (await getEventSchema(eventId))!;
  const hash = phone ? hashPhone(phone) : '';

  let p = inv
    ? await one<{ id: string; line_user_id: string | null; phone_masked: string; phone_hash?: string }>('SELECT id, line_user_id, phone_masked, phone_hash FROM sia_participants WHERE id = ?', [inv.participantId])
    : await one<{ id: string; line_user_id: string | null; phone_masked: string; phone_hash?: string }>('SELECT id, line_user_id, phone_masked FROM sia_participants WHERE phone_hash = ?', [hash]);
  if (inv && !p) throw new SurveyError('INVITE_EXPIRED', '找不到您的報名資料，請輸入手機號碼後再送出', 400, { phone: '請輸入手機號碼' });
  // 修改手機號碼：新號碼不可已屬於其他參加者
  const phoneChanged = !!(inv && change && p && p.phone_hash !== hash);
  if (phoneChanged) {
    const other = await one<{ id: string }>('SELECT id FROM sia_participants WHERE phone_hash = ? AND id <> ?', [hash, p!.id]);
    if (other) throw new SurveyError('PHONE_IN_USE', '這支手機號碼已有其他參加者使用，無法變更', 409, { phone: '這支手機號碼已有其他參加者使用，請確認後再輸入' });
  }
  const masked = phone ? maskPhone(phone) : (p?.phone_masked ?? '');
  // 後續階段沿用 T0 的身分（一般／幹部），確保題組一致；在 LINE 連結中修改身分時改用新身分
  let role = input.role;
  let roleChangedFrom: Role | null = null;
  if (p && stage !== 'T0' && inv && change) {
    const base = await one<{ role: Role }>(`SELECT role FROM sia_responses WHERE event_id=? AND participant_id=? AND stage='T0'`, [eventId, p.id]);
    if (base && base.role !== role) roleChangedFrom = base.role;
  } else if (p && stage !== 'T0') {
    const base = await one<{ role: Role }>(`SELECT role FROM sia_responses WHERE event_id=? AND participant_id=? AND stage='T0'`, [eventId, p.id]);
    if (base) role = base.role;
  }

  const questions = questionsFor(schema, stage, role);
  const allowed = new Set(questions.map((q) => q.id));
  const answers: Answers = Object.fromEntries(Object.entries(input.answers).filter(([k]) => allowed.has(k)));
  const errors = validateAnswers(questions, answers);
  if (Object.keys(errors).length) throw new SurveyError('VALIDATION', '部分題目尚未完成', 422, errors);

  if (!p) {
    const id = shortId('P', 10);
    await run(`INSERT INTO sia_participants (id, phone_hash, phone_masked, name, is_fgs, supervisor_area, fgs_branch) VALUES (?,?,?,?,?,?,?)`,
      [id, hash, masked, input.name.slice(0, 30), input.is_fgs ? 1 : 0, input.is_fgs ? input.supervisor_area : '', input.is_fgs ? input.fgs_branch : '']);
    p = { id, line_user_id: null, phone_masked: masked };
  } else if (stage === 'T0') {
    await run(`UPDATE sia_participants SET name = COALESCE(NULLIF(?, ''), name), is_fgs=?, supervisor_area=?, fgs_branch=? WHERE id=?`,
      [input.name.slice(0, 30), input.is_fgs ? 1 : 0, input.is_fgs ? input.supervisor_area : '', input.is_fgs ? input.fgs_branch : '', p.id]);
  }

  const exists = await one<{ id: string }>('SELECT id FROM sia_responses WHERE event_id=? AND participant_id=? AND stage=?', [eventId, p.id, stage]);
  if (exists) throw new SurveyError('DUPLICATE', '您已完成此階段問卷，感謝您！', 409);

  // 參加者修改了手機號碼／參與身分：更新參加者資料與本活動的基線（T0）身分，之後的推播與 T2、T3 都依新資料帶入
  if (inv && change && (phoneChanged || roleChangedFrom)) {
    if (phoneChanged) await run('UPDATE sia_participants SET phone_hash = ?, phone_masked = ? WHERE id = ?', [hash, masked, p.id]);
    if (roleChangedFrom) await run(`UPDATE sia_responses SET role = ? WHERE event_id = ? AND participant_id = ? AND stage = 'T0'`, [role, eventId, p.id]);
    await audit('participant', 'participant.identity_change', p.id,
      [phoneChanged ? `手機 ${p.phone_masked} → ${masked}` : '', roleChangedFrom ? `基線身分 ${roleChangedFrom === 'cadre' ? '佛光山幹部' : '一般參加者'} → ${role === 'cadre' ? '佛光山幹部' : '一般參加者'}（${eventId}）` : ''].filter(Boolean).join('；') + `（${stage} 填寫時變更）`);
  }

  const dims = computeDimScores(schema, stage, role, answers);
  await run(`INSERT INTO sia_responses (id, event_id, participant_id, stage, role, answers_json, dim_scores_json) VALUES (?,?,?,?,?,?,?)`,
    [shortId('RS', 12), eventId, p.id, stage, role, JSON.stringify(answers), JSON.stringify(dims)]);

  if (stage === 'T0') await scheduleFollowups(eventId, ev.event_date, p.id, p.line_user_id);
  await markAnswered(eventId, p.id, stage);
  await audit('participant', 'survey.submit', `${eventId}/${stage}`, `${masked}${inv ? '（LINE 連結）' : ''}`);

  // 填完這一階段後，下一階段若已開放（且已到推播時間），立即推播到參加者的 LINE；尚未開放的照排程日期發送
  const lineBound = await isLineBound(p.line_user_id);
  let nextSent: Stage | null = null;
  if (lineBound) {
    try { nextSent = await pushNextStage(eventId, p.id); } catch { /* 推播失敗不影響問卷送出 */ }
  }

  const token = await signSession({ kind: 'participant', sub: p.id, exp: Date.now() + 2 * 3600_000 });
  return { ok: true, role, masked, nextSent, lineBound, token };
}

/**
 * 綁定 LINE：
 * - 推播通道為 LINE 且已完成「測試連線」（取得官方帳號 ID）→ 產生 6 碼綁定碼，開啟官方帳號聊天室預填「綁定 XXXXXX」，
 *   參加者送出後由 Webhook 取得真實 LINE userId 完成綁定。
 * - 其他情況（Mock 展示）→ 寫入模擬 ID。
 */
export async function startLineBinding(token: string): Promise<
  { mode: 'line'; url: string; code: string; basicId: string; displayName: string } | { mode: 'mock' }
> {
  const s = await verifySession(token, 'participant');
  if (!s) throw new SurveyError('UNAUTHORIZED', '連結已過期，請重新填寫後再綁定', 401);
  const settings = await getSettings();
  if (settings.notify_driver === 'line' && settings.line_basic_id) {
    const code = shortId('', 6);
    await run(`INSERT INTO sia_line_bindings (code, participant_id, expires_at) VALUES (?, ?, datetime('now', '+30 minutes'))`, [code, s.sub]);
    return { mode: 'line', code, basicId: settings.line_basic_id, displayName: settings.line_display_name ?? '', url: lineOaMessageUrl(settings.line_basic_id, `${BIND_PREFIX} ${code}`) };
  }
  const lineId = `Umock${shortId('', 12).toLowerCase()}`;
  await run('UPDATE sia_participants SET line_user_id = COALESCE(line_user_id, ?) WHERE id = ?', [lineId, s.sub]);
  await requeueAfterBind(s.sub); // 重排並補發先前因未綁定而略過的推播
  return { mode: 'mock' };
}

/** Webhook 收到「綁定 XXXXXX」時呼叫：以真實 LINE userId 完成綁定 */
export async function completeLineBinding(code: string, lineUserId: string): Promise<'ok' | 'invalid' | 'expired' | 'already'> {
  const b = await one<{ participant_id: string; expired: number; used_at: string | null }>(
    `SELECT participant_id, CASE WHEN expires_at < datetime('now') THEN 1 ELSE 0 END AS expired, used_at FROM sia_line_bindings WHERE code = ?`, [code.toUpperCase()]);
  if (!b) return 'invalid';
  if (b.used_at) {
    // 同一個 LINE 帳號重複傳送已用過的綁定碼：告知已完成綁定；其他帳號一律視為無效
    const p = await one<{ line_user_id: string | null }>('SELECT line_user_id FROM sia_participants WHERE id = ?', [b.participant_id]);
    return p?.line_user_id === lineUserId ? 'already' : 'invalid';
  }
  if (Number(b.expired) === 1) return 'expired';
  await run('UPDATE sia_participants SET line_user_id = ? WHERE id = ?', [lineUserId, b.participant_id]);
  await run(`UPDATE sia_line_bindings SET used_at = datetime('now') WHERE code = ?`, [code.toUpperCase()]);
  // 因未綁定 LINE 而略過或失敗的推播重新排入待發送，並立即補發已到期、開放中的問卷通知
  const r = await requeueAfterBind(b.participant_id);
  await audit('line', 'line.bind', b.participant_id, `已透過官方帳號完成綁定${r && r.sent ? `，自動補發 ${r.sent} 則推播` : ''}`);
  return 'ok';
}

/**
 * 後台重設 LINE 綁定：清除參加者的 LINE userId，並讓尚未使用的綁定碼立即失效。
 * 之後參加者重新開啟任一問卷（或填下一階段）時，完成頁會再出現綁定卡片。
 * 待發送的提醒保留；發送時因未綁定被略過的，重新綁定後會自動重排。
 */
export async function resetLineBinding(participantId: string, actor = 'admin'): Promise<{ masked: string }> {
  await ensureDb();
  const p = await one<{ id: string; phone_masked: string; line_user_id: string | null }>(
    'SELECT id, phone_masked, line_user_id FROM sia_participants WHERE id = ?', [participantId]);
  if (!p) throw new SurveyError('NOT_FOUND', '找不到這位參加者', 404);
  await run('UPDATE sia_participants SET line_user_id = NULL WHERE id = ?', [p.id]);
  await run(`UPDATE sia_line_bindings SET expires_at = datetime('now', '-1 second') WHERE participant_id = ? AND used_at IS NULL`, [p.id]);
  await audit(actor, 'line.reset', p.id, `${p.phone_masked} 重設 LINE 綁定${p.line_user_id ? '' : '（原本未綁定）'}`);
  return { masked: p.phone_masked };
}

/**
 * 已填寫過此階段的參加者回到問卷（完成頁「您已完成這份問卷」）：若有下一個開放中的問卷要填，推播到他的 LINE。
 * 以手機號碼或 LINE 推播連結的邀請憑證辨識參加者，且必須已填寫此階段。
 */
export async function pushNextForReturning(eventId: string, stage: Stage, by: { phone?: string; invite?: string }): Promise<{ nextSent: Stage | null }> {
  await ensureDb();
  const ev = (await canonicalEventId(eventId)) ?? eventId;
  let pid: string | null = null;
  if (by.invite) pid = (await verifyInvite(ev, stage, by.invite))?.participantId ?? null;
  if (!pid && by.phone) {
    const phone = normalizePhone(by.phone);
    if (phone) pid = (await one<{ id: string }>('SELECT id FROM sia_participants WHERE phone_hash = ?', [hashPhone(phone)]))?.id ?? null;
  }
  if (!pid) return { nextSent: null };
  const done = await one<{ id: string }>('SELECT id FROM sia_responses WHERE event_id = ? AND participant_id = ? AND stage = ?', [ev, pid, stage]);
  const p = await one<{ line_user_id: string | null }>('SELECT line_user_id FROM sia_participants WHERE id = ?', [pid]);
  if (!done || !(await isLineBound(p?.line_user_id ?? null))) return { nextSent: null };
  try { return { nextSent: await pushNextStage(ev, pid) }; } catch { return { nextSent: null }; }
}
