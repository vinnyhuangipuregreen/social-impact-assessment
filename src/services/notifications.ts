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
async function stageLocks(rows: { event_id: string; stage: Stage }[]) {
  const map = new Map<string, { locked: boolean; opensOn: string | null }>();
  for (const id of [...new Set(rows.map((r) => r.event_id))]) {
    const ev = await getEvent(id);
    for (const s of ['T0', 'T1', 'T2', 'T3'] as Stage[]) {
      const st = ev?.stages[s];
      map.set(`${id}|${s}`, { locked: st?.state === 'locked', opensOn: st?.opensOn ?? null });
    }
  }
  return (r: { event_id: string; stage: Stage }) => map.get(`${r.event_id}|${r.stage}`) ?? { locked: false, opensOn: null };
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
      return rows.map((r) => {
        const l = lock(r);
        return { ...r, send_count: Number(r.send_count ?? 0), line_bound: Number(r.line_bound ?? 0), participant_name: r.participant_name ? maskName(r.participant_name) : '',
          stage_locked: l.locked ? 1 : 0, opens_on: l.opensOn };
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

export function buildMessage(n: { event_id: string; event_name?: string; participant_id: string; phone_masked?: string; stage: Stage }, lineUserId: string | null): NotifyMessage {
  const meta = STAGE_META[n.stage];
  return {
    to: { participantId: n.participant_id, lineUserId, phoneMasked: n.phone_masked ?? '' },
    title: `${n.event_name ?? ''}｜${meta.label}已開放`,
    body: `感謝您參與「${n.event_name ?? ''}」！${meta.label}已開放填寫，您的回饋將幫助我們看見真實的改變。`,
    url: `${publicBaseUrl()}/survey/${n.event_id}/${n.stage}`,
    eventName: n.event_name ?? '',
    stageLabel: meta.label,
  };
}

/** 發送到期推播（排程器、Vercel Cron、後台「立即模擬發送」共用） */
export async function dispatchDue(opts: { ids?: string[]; limit?: number; actor?: string } = {}) {
  await ensureDb();
  await getLifecycle(); // 推播文案使用後台設定的階段名稱
  const { driver: driverName, cfg } = await notifyConfig();
  const driver = getDriver(driverName);
  const now = new Date().toISOString();
  const args: InValue[] = [];
  let where = "n.status = 'pending' AND n.scheduled_at <= ?";
  args.push(now);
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
  let sent = 0, failed = 0, skipped = 0, notOpen = 0;
  const reasons = new Map<string, number>();
  const lock = await stageLocks(rows);
  for (const n of rows) {
    // 問卷尚未開放：不發送、維持「待發送」，等開放當天由排程自動發送
    if (lock(n).locked) { notOpen++; continue; }
    const msg = buildMessage(n, n.line_user_id);
    const res = await driver.send(msg, cfg);
    const status = res.ok ? 'sent' : res.skip ? 'skipped' : 'failed';
    await run(`UPDATE sia_notifications SET status=?, channel=?, sent_at=?, error=?, payload=?, send_count = send_count + ? WHERE id=?`,
      [status, res.channel, new Date().toISOString(), res.error ?? null, JSON.stringify({ title: msg.title, url: msg.url, driver: driver.name }),
       status === 'skipped' ? 0 : 1, n.id]);
    if (res.ok) sent++; else if (res.skip) skipped++; else failed++;
    if (!res.ok && res.error) reasons.set(res.error, (reasons.get(res.error) ?? 0) + 1);
  }
  if (notOpen) reasons.set(`問卷尚未開放，未發送`, notOpen);
  const reasonText = [...reasons.entries()].map(([r, c]) => `${r}（${c}）`).join('；');
  await audit(opts.actor ?? 'scheduler', 'notify.dispatch', driver.name, `處理 ${rows.length} 筆：成功 ${sent}、略過 ${skipped}、失敗 ${failed}${notOpen ? `、尚未開放 ${notOpen}` : ''}${reasonText ? `｜${reasonText}` : ''}`);
  return { processed: rows.length, sent, failed, skipped, notOpen, driver: driver.name, reasons: [...reasons.keys()] };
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
