import { createHmac } from 'node:crypto';
import { safeEqual } from '@/lib/security';
import { getSettings, audit } from '@/services/settings';
import { completeLineBinding } from '@/services/survey';
import { BIND_RE, isValidLineUserId } from '@/lib/line';
import { STAGE_META } from '@/lib/types';
import { getLifecycle } from '@/services/lifecycle';

export const dynamic = 'force-dynamic';

type LineEvent = {
  type: string; replyToken?: string;
  source?: { type: string; userId?: string };
  message?: { type: string; text?: string };
};

async function reply(token: string, replyToken: string | undefined, text: string) {
  if (!token || !replyToken) return;
  try {
    await fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ replyToken, messages: [{ type: 'text', text }] }),
      signal: AbortSignal.timeout(8000),
    });
  } catch { /* 回覆失敗不影響綁定 */ }
}

/**
 * LINE Messaging API Webhook
 * - 驗證 X-Line-Signature
 * - 收到「綁定 XXXXXX」→ 以真實 userId 完成參加者綁定並回覆結果
 * - 加入好友（follow）→ 回覆綁定說明
 */
export async function POST(req: Request) {
  const body = await req.text();
  const s = await getSettings();
  const secret = s.line_channel_secret;
  if (!secret) return new Response('channel secret not configured', { status: 503 });
  const sig = req.headers.get('x-line-signature') ?? '';
  const expected = createHmac('sha256', secret).update(body).digest('base64');
  if (!safeEqual(sig, expected)) return new Response('invalid signature', { status: 401 });

  let events: LineEvent[] = [];
  try { events = (JSON.parse(body) as { events?: LineEvent[] }).events ?? []; } catch { /* ignore */ }
  const token = s.line_channel_access_token;
  await getLifecycle().catch(() => null);

  for (const ev of events) {
    const userId = ev.source?.userId;
    if (ev.type === 'follow') {
      await reply(token, ev.replyToken, `感謝您加入 SIA 社會影響力評估！\n填寫完活動問卷後，點選「綁定 LINE」即可在${STAGE_META.T2.short}、${STAGE_META.T3.short}追蹤問卷開放時收到提醒。`);
      continue;
    }
    if (ev.type !== 'message' || ev.message?.type !== 'text' || !userId || !isValidLineUserId(userId)) continue;
    const m = (ev.message.text ?? '').match(BIND_RE);
    if (!m) continue;
    const r = await completeLineBinding(m[1], userId);
    await reply(token, ev.replyToken,
      r === 'ok' ? '✅ 綁定成功！之後的追蹤問卷開放時，我們會透過 LINE 提醒您。'
        : r === 'already' ? '✓ 您的 LINE 已完成綁定，無需重複傳送，之後的問卷提醒會傳到這裡。'
        : r === 'expired' ? '綁定碼已過期（有效 30 分鐘），請回到問卷完成頁重新點選「綁定 LINE」。'
          : '找不到這組綁定碼，請確認後再傳送，或回到問卷完成頁重新點選「綁定 LINE」。');
  }
  await audit('line', 'webhook', events.map((e) => e.type).join(',') || 'verify');
  return new Response('ok');
}
