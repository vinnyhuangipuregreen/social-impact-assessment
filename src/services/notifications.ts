import { all, run, one } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { getSettings, audit, updateSettings } from './settings';
import { isValidLineUserId } from '@/lib/line';
import { getDriver, type NotifyConfig, type NotifyMessage } from '@/adapters/notification';
import type { NotificationRow, Stage } from '@/lib/types';
import { STAGE_META } from '@/lib/types';
import { addDays, maskName, taipeiMorningIso, shortId } from '@/lib/util';
import { cycleForEvent, getLifecycle } from './lifecycle';
import { getEvent } from './events';
import { signSession } from '@/lib/session';
import type { InValue } from '@libsql/client';

export function publicBaseUrl(): string {
  if (process.env.SIA_PUBLIC_URL) return process.env.SIA_PUBLIC_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return 'http://localhost:3000';
}

/** 參加者完成 T0 後，自動建立 T1~T3 推播排程 */
export async function scheduleFollowups(eventId: string, eventDate: string, participantId: string, lineUserId: string | null): Promise<void> {
  const c = await cycleForEvent(eventId); // 依此活動套用的週期版本排程
  for (const stage of ['T1', 'T2', 'T3'] as Stage[]) {
    if (!c.stages[stage].notify) continue; // 此階段關閉推播
    const at = taipeiMorningIso(addDays(eventDate, c.stages[stage].open ?? 0), c.remindHour);
    await run(`INSERT INTO sia_notifications (id, event_id, participant_id, stage, channel, status, scheduled_at, payload)
               VALUES (?,?,?,?,?, 'pending', ?, '') ON CONFLICT(event_id, participant_id, stage) DO NOTHING`,
      [shortId('NT', 10), eventId, participantId, stage, lineUserId ? 'line' : 'sms', at]);
  }
}

/** 填答後，將該階段的待發推播標記為「已完成，免發送」 */
export async function markAnswered(eventId: string, participantId: string, stage: Stage): Promise<void> {
  await run(`UPDATE sia_notifications SET status='skipped', error='已填答' WHERE event_id=? AND participant_id=? AND stage=? AND status='pending'`,
    [eventId, participantId, stage]);
}

/** 查詢各筆推播的問卷是否仍未開放（依活動套用的問卷週期與時間鎖） */
type LockInfo = { locked: boolean; closed: boolean; opensOn: string | null; rebindStage: Stage | null; rebindOpensOn: string | null };
async function stageLocks(rows: { event_id: string; stage: Stage }[]) {
  const map = new Map<string, LockInfo>();
  for (const id of [...new Set(rows.map((r) => r.event_id))]) {
    const ev = await getEvent(id);
    const rb = ev ? rebindTarget(ev.stages) : { stage: null, opensOn: null };
    for (const s of ['T0', 'T1', 'T2', 'T3'] as Stage[]) {
      const st = ev?.stages[s];
      map.set(`${id}|${s}`, { locked: st?.state === 'locked', closed: st?.state === 'closed', opensOn: st?.opensOn ?? null, rebindStage: rb.stage, rebindOpensOn: rb.opensOn });
    }
  }
  return (r: { event_id: string; stage: Stage }) => map.get(`${r.event_id}|${r.stage}`) ?? { locked: false, closed: false, opensOn: null, rebindStage: null, rebindOpensOn: null };
}

/** 重新綁定要開啟哪一份問卷：優先目前開放中的 T1～T3（再來 T0）；都未開放時用下一個即將開放的階段 */
export function rebindTarget(stages: Record<Stage, { state: string; opensOn: string | null }>): { stage: Stage | null; opensOn: string | null } {
  const order: Stage[] = ['T1', 'T2', 'T3', 'T0'];
  const open = order.find((s) => stages[s]?.state === 'open');
  if (open) return { stage: open, opensOn: null };
  const next = (['T1', 'T2', 'T3'] as Stage[]).find((s) => stages[s]?.state === 'locked');
  if (next) return { stage: next, opensOn: stages[next].opensOn };
  return { stage: null, opensOn: null }; // 問卷都已截止，不需要重新綁定
}

/**
 * 一次只推播一個階段：同一位參加者、同一個活動，前面的階段（T1～）還在開放中又還沒填寫時，後面的階段先不發送。
 * 回傳「正在等待哪一個階段」，沒有要等的就回傳 null。
 */
async function earlierBlocker(rows: { event_id: string; participant_id: string; stage: Stage }[], lock: (r: { event_id: string; stage: Stage }) => LockInfo) {
  const pairs = [...new Set(rows.map((r) => `${r.event_id}|${r.participant_id}`))];
  const answered = new Set<string>();
  for (let i = 0; i < pairs.length; i += 200) {
    const chunk = pairs.slice(i, i + 200).map((k) => k.split('|'));
    if (!chunk.length) continue;
    const got = await all<{ event_id: string; participant_id: string; stage: string }>(
      `SELECT event_id, participant_id, stage FROM sia_responses WHERE ${chunk.map(() => '(event_id = ? AND participant_id = ?)').join(' OR ')}`, chunk.flat());
    for (const g of got) answered.add(`${g.event_id}|${g.participant_id}|${g.stage}`);
  }
  return (n: { event_id: string; participant_id: string; stage: Stage }): Stage | null => {
    for (const s of ['T1', 'T2', 'T3'] as Stage[]) {
      if (s >= n.stage) break;
      if (answered.has(`${n.event_id}|${n.participant_id}|${s}`)) continue;
      if (lock({ event_id: n.event_id, stage: s }).closed) continue;
      return s;
    }
    return null;
  };
}

export interface NotifyQuery { status?: string; scope?: 'due' | 'upcoming' | 'all'; limit?: number; eventId?: string; q?: string }

export async function listNotifications(q: NotifyQuery = {}): Promise<NotificationRow[]> {
  await ensureDb();
  const where: string[] = [];
  const args: InValue[] = [];
  const now = new Date().toISOString();
  if (q.status) { where.push('n.status = ?'); args.push(q.status); }
  if (q.scope === 'due') { where.push("n.status = 'pending' AND n.scheduled_at <= ?"); args.push(now); }
  if (q.scope === 'upcoming') { where.push("n.status = 'pending' AND n.scheduled_at > ?"); args.push(now); }
  if (q.eventId) { where.push('n.event_id = ?'); args.push(q.eventId); }
  // 搜尋：活動名稱／代碼、手機（可輸入末碼）、姓名、佛光人分會、階段、通道
  const kw = (q.q ?? '').trim();
  if (kw) {
    const like = `%${kw.replace(/[%_]/g, '')}%`;
    const digits = kw.replace(/\D/g, '');
    where.push(`(e.name LIKE ? OR e.id LIKE ? OR p.name LIKE ? OR p.fgs_branch LIKE ? OR n.stage LIKE ? OR n.channel LIKE ?${digits ? " OR REPLACE(REPLACE(p.phone_masked,'-',''),'*','') LIKE ?" : ''})`);
    args.push(like, like, like, like, like, like, ...(digits ? [`%${digits}%`] : []));
  }
  const order = q.scope === 'upcoming' || q.scope === 'due' ? 'n.scheduled_at ASC' : 'COALESCE(n.sent_at, n.scheduled_at) DESC';
  args.push(q.limit ?? 100);
  return all<NotificationRow>(
    `SELECT n.*, e.name AS event_name, p.phone_masked, p.name AS participant_name, p.is_fgs, p.fgs_branch, p.supervisor_area,
            CASE WHEN p.line_user_id IS NULL OR p.line_user_id = '' THEN 0 ELSE 1 END AS line_bound
     FROM sia_notifications n
     JOIN sia_events e ON e.id = n.event_id JOIN sia_participants p ON p.id = n.participant_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order} LIMIT ?`, args)
    .then(async (rows) => {
      const lock = await stageLocks(rows);
      const waitFor = await earlierBlocker(rows, lock);
      return rows.map((r) => {
        const l = lock(r);
        return { ...r, send_count: Number(r.send_count ?? 0), line_bound: Number(r.line_bound ?? 0), participant_name: r.participant_name ? maskName(r.participant_name) : '',
          stage_locked: l.locked ? 1 : 0, opens_on: l.opensOn, rebind_stage: l.rebindStage, rebind_opens_on: l.rebindOpensOn,
          waiting_for: r.status === 'pending' ? waitFor(r) : null };
      });
    });
}

export async function notificationStats() {
  await ensureDb();
  const now = new Date().toISOString();
  const r = await one<{ due: number; upcoming: number; sent: number; failed: number; skipped: number }>(
    `SELECT SUM(CASE WHEN status='pending' AND scheduled_at <= ? THEN 1 ELSE 0 END) AS due,
            SUM(CASE WHEN status='pending' AND scheduled_at > ? THEN 1 ELSE 0 END) AS upcoming,
            SUM(CASE WHEN status='sent' THEN 1 ELSE 0 END) AS sent,
            SUM(CASE WHEN status='failed' THEN 1 ELSE 0 END) AS failed,
            SUM(CASE WHEN status='skipped' THEN 1 ELSE 0 END) AS skipped FROM sia_notifications`, [now, now]);
  return { due: Number(r?.due ?? 0), upcoming: Number(r?.upcoming ?? 0), sent: Number(r?.sent ?? 0), failed: Number(r?.failed ?? 0), skipped: Number(r?.skipped ?? 0) };
}

export async function notifyConfig(): Promise<{ driver: string; cfg: NotifyConfig }> {
  const s = await getSettings();
  return {
    driver: s.notify_driver || 'mock',
    cfg: { webhookUrl: s.webhook_url, lineToken: s.line_channel_access_token, lineEndpoint: s.line_api_endpoint },
  };
}

/** 推播連結內的邀請憑證有效天數（涵蓋問卷開放期間） */
const INVITE_DAYS = 60;
export async function inviteToken(participantId: string, eventId: string, stage: Stage): Promise<string> {
  return signSession({ kind: 'invite', sub: participantId, ev: eventId, stage, exp: Date.now() + INVITE_DAYS * 86400_000 });
}

export function buildMessage(n: { event_id: string; event_name?: string; participant_id: string; phone_masked?: string; stage: Stage }, lineUserId: string | null, invite?: string): NotifyMessage {
  const meta = STAGE_META[n.stage];
  return {
    to: { participantId: n.participant_id, lineUserId, phoneMasked: n.phone_masked ?? '' },
    title: `${n.event_name ?? ''}｜${meta.label}已開放`,
    body: `感謝您參與「${n.event_name ?? ''}」！${meta.label}已開放填寫，您的回饋將幫助我們看見真實的改變。`,
    // 帶邀請憑證：開啟後自動帶入 T0 報名時的手機（遮罩）與參與身分
    url: `${publicBaseUrl()}/survey/${n.event_id}/${n.stage}${invite ? `?t=${encodeURIComponent(invite)}` : ''}`,
    eventName: n.event_name ?? '',
    stageLabel: meta.label,
  };
}

/** 發送到期推播（排程器、Vercel Cron、後台「立即模擬發送」共用） */
const CLOSED_MSG = '問卷已截止，未發送';

export async function dispatchDue(opts: { ids?: string[]; limit?: number; actor?: string; participantId?: string } = {}) {
  await ensureDb();
  await getLifecycle(); // 推播文案使用後台設定的階段名稱
  const { driver: driverName, cfg } = await notifyConfig();
  const driver = getDriver(driverName);
  const now = new Date().toISOString();
  const auto = !opts.ids?.length;
  // 「發送中」超過 10 分鐘仍未完成（例如上一次執行中斷）→ 放回待發送，讓下一次排程接手
  if (auto) await run(`UPDATE sia_notifications SET status = 'pending' WHERE status = 'sending' AND (sent_at IS NULL OR sent_at < ?)`,
    [new Date(Date.now() - 10 * 60_000).toISOString()]);
  const args: InValue[] = [];
  let where = "n.status = 'pending' AND n.scheduled_at <= ?";
  args.push(now);
  if (opts.participantId) { where += ' AND n.participant_id = ?'; args.push(opts.participantId); }
  if (opts.ids?.length) {
    // 指定發送（單筆或勾選）：任何狀態都可再次發送，發送次數會累加
    where = `n.id IN (${opts.ids.map(() => '?').join(',')})`;
    args.length = 0;
    args.push(...opts.ids);
  }
  args.push(opts.limit ?? 200);
  const rows = await all<NotificationRow & { line_user_id: string | null }>(
    `SELECT n.*, e.name AS event_name, p.phone_masked, p.line_user_id FROM sia_notifications n
     JOIN sia_events e ON e.id = n.event_id JOIN sia_participants p ON p.id = n.participant_id
     WHERE ${where} ORDER BY n.scheduled_at LIMIT ?`, args);
  let sent = 0, failed = 0, skipped = 0, notOpen = 0, waiting = 0;
  const reasons = new Map<string, number>();
  const lock = await stageLocks(rows);
  const waitFor = await earlierBlocker(rows, lock);
  for (const n of rows) {
    // 問卷尚未開放：不發送、維持「待發送」，等開放當天由排程自動發送
    if (lock(n).locked) { notOpen++; continue; }
    // 問卷已截止：不再發送「已開放」通知，標記為略過
    if (lock(n).closed) {
      await run(`UPDATE sia_notifications SET status = 'skipped', error = ? WHERE id = ?`, [CLOSED_MSG, n.id]);
      skipped++; reasons.set(CLOSED_MSG, (reasons.get(CLOSED_MSG) ?? 0) + 1); continue;
    }
    // 一次只推播一個階段：前一階段還沒填寫（且仍開放）時先不發送，維持「待發送」
    if (waitFor(n)) { waiting++; continue; }
    // 先搶到這一筆才發送：排程可能同時被呼叫多次（外部排程＋Vercel Cron），避免同一則推播重複發送
    if (auto && !(await run(`UPDATE sia_notifications SET status = 'sending', sent_at = ? WHERE id = ? AND status = 'pending'`, [new Date().toISOString(), n.id]))) continue;
    const msg = buildMessage(n, n.line_user_id, await inviteToken(n.participant_id, n.event_id, n.stage));
    const res = await driver.send(msg, cfg);
    const status = res.ok ? 'sent' : res.skip ? 'skipped' : 'failed';
    await run(`UPDATE sia_notifications SET status=?, channel=?, sent_at=?, error=?, payload=?, send_count = send_count + ? WHERE id=?`,
      [status, res.channel, new Date().toISOString(), res.error ?? null, JSON.stringify({ title: msg.title, url: msg.url, driver: driver.name }),
       status === 'skipped' ? 0 : 1, n.id]);
    if (res.ok) sent++; else if (res.skip) skipped++; else failed++;
    if (!res.ok && res.error) reasons.set(res.error, (reasons.get(res.error) ?? 0) + 1);
  }
  if (notOpen) reasons.set(`問卷尚未開放，未發送`, notOpen);
  if (waiting) reasons.set(`等待前一階段問卷填寫後再發送`, waiting);
  const reasonText = [...reasons.entries()].map(([r, c]) => `${r}（${c}）`).join('；');
  await audit(opts.actor ?? 'scheduler', 'notify.dispatch', driver.name, `處理 ${rows.length} 筆：成功 ${sent}、略過 ${skipped}、失敗 ${failed}${notOpen ? `、尚未開放 ${notOpen}` : ''}${waiting ? `、等待前一階段 ${waiting}` : ''}${reasonText ? `｜${reasonText}` : ''}`);
  return { processed: rows.length, sent, failed, skipped, notOpen, waiting, driver: driver.name, reasons: [...reasons.keys()] };
}

export async function testDriver(name: string) {
  const { cfg } = await notifyConfig();
  const r = await getDriver(name).test(cfg);
  // 記下 LINE 官方帳號 ID，供「綁定 LINE」按鈕開啟聊天室使用
  if (name === 'line' && r.ok && r.basicId) await updateSettings({ line_basic_id: r.basicId, line_display_name: r.displayName ?? '' });
  return r;
}

export async function lineBindingStats() {
  await ensureDb();
  const rows = await all<{ line_user_id: string | null }>('SELECT line_user_id FROM sia_participants');
  const valid = rows.filter((r) => isValidLineUserId(r.line_user_id)).length;
  const invalid = rows.filter((r) => r.line_user_id && !isValidLineUserId(r.line_user_id)).length;
  return { total: rows.length, valid, invalid, none: rows.length - valid - invalid };
}

/**
 * 參加者（重新）綁定 LINE 後：因未綁定被略過／失敗的推播重新排入待發送（已填答的階段不重排），
 * 並立即補發已到期、問卷開放中的推播，管理員不用再手動按「重新發送」。
 */
export async function requeueAfterBind(participantId: string) {
  const answered = `EXISTS (SELECT 1 FROM sia_responses r WHERE r.event_id = sia_notifications.event_id AND r.participant_id = sia_notifications.participant_id AND r.stage = sia_notifications.stage)`;
  const unbound = `((status = 'skipped' AND error LIKE '%LINE%') OR (status = 'failed' AND error LIKE '%LINE API 400%'))`;
  await run(`UPDATE sia_notifications SET status = 'skipped', error = '已填答' WHERE participant_id = ? AND ${unbound} AND ${answered}`, [participantId]);
  await run(`UPDATE sia_notifications SET status = 'pending', error = NULL WHERE participant_id = ? AND ${unbound}`, [participantId]);
  await run(`UPDATE sia_notifications SET channel = 'line' WHERE participant_id = ? AND status = 'pending'`, [participantId]);
  try {
    const r = await dispatchDue({ participantId, actor: 'line' });
    return r;
  } catch (e) {
    await audit('line', 'notify.resend_after_bind', participantId, `補發失敗：${(e as Error).message}`);
    return null;
  }
}

export interface RebindRow { participant_id: string; phone_masked: string; name: string; was_reset: number; stages: string }

/** 分會籌備專區：此活動中尚未綁定（或已被解除綁定）LINE、仍有問卷提醒要收的參加者 */
export async function listRebindNeeded(eventId: string): Promise<RebindRow[]> {
  await ensureDb();
  const s = await getSettings();
  const rows = await all<{ participant_id: string; phone_masked: string; name: string; line_user_id: string | null; was_reset: number; stages: string }>(
    `SELECT p.id AS participant_id, p.phone_masked, p.name, p.line_user_id,
            CASE WHEN EXISTS (SELECT 1 FROM sia_audit_logs a WHERE a.action = 'line.reset' AND a.target = p.id) THEN 1 ELSE 0 END AS was_reset,
            GROUP_CONCAT(n.stage, '、') AS stages
     FROM sia_notifications n JOIN sia_participants p ON p.id = n.participant_id
     WHERE n.event_id = ? AND (n.status = 'pending' OR (n.status = 'skipped' AND n.error LIKE '%LINE%') OR (n.status = 'failed' AND n.error LIKE '%LINE API 400%'))
     GROUP BY p.id ORDER BY p.phone_masked`, [eventId]);
  const isLine = (s.notify_driver || 'mock') === 'line';
  // 只列出還收得到的提醒：已截止的階段不算（聯絡了也填不到）
  const ev = await getEvent(eventId);
  const alive = (st: string) => !!ev && ev.stages[st as Stage]?.state !== 'closed';
  return rows
    .filter((r) => (isLine ? !isValidLineUserId(r.line_user_id) : !r.line_user_id))
    .map((r) => ({ participant_id: r.participant_id, phone_masked: r.phone_masked, name: r.name ? maskName(r.name) : '', was_reset: Number(r.was_reset),
      stages: [...new Set((r.stages ?? '').split('、'))].filter(alive).sort().join('、') }))
    .filter((r) => r.stages);
}

/** 同一則推播短時間內不重複發送（避免參加者反覆開啟完成頁時一直收到） */
const RESEND_GAP_MIN = 10;

/**
 * 推播「下一個要填的問卷」：此活動中第一個開放中、尚未填寫的階段（T1～T3）。
 * 尚未發送就發送；先前已發送過（例如參加者沒看到）則超過 10 分鐘可再推一次。回傳推播的階段，沒有就回傳 null。
 */
export async function pushNextStage(eventId: string, participantId: string): Promise<Stage | null> {
  const ev = await getEvent(eventId);
  if (!ev) return null;
  const answered = new Set((await all<{ stage: string }>('SELECT stage FROM sia_responses WHERE event_id = ? AND participant_id = ?', [eventId, participantId])).map((r) => r.stage));
  const next = (['T1', 'T2', 'T3'] as Stage[]).find((s) => !answered.has(s) && ev.stages[s]?.state !== 'closed');
  if (!next || ev.stages[next]?.state !== 'open') return null; // 下一階段還沒開放：等排程日期再發送
  const n = await one<{ id: string; status: string; sent_at: string | null }>(
    'SELECT id, status, sent_at FROM sia_notifications WHERE event_id = ? AND participant_id = ? AND stage = ?', [eventId, participantId, next]);
  if (!n) return null;
  if (n.status === 'sent' && n.sent_at && Date.now() - new Date(n.sent_at).getTime() < RESEND_GAP_MIN * 60_000) return null;
  const r = await dispatchDue({ ids: [n.id], actor: 'survey' });
  return r.sent > 0 ? next : null;
}
