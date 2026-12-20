import type { NotificationDriver } from './index';
import { buildFlexMessage } from './flex';
import { isValidLineUserId } from '@/lib/line';

/** LINE OA Plus 驅動：Messaging API Push Message（Flex） */
export const lineDriver: NotificationDriver = {
  name: 'line',
  label: 'LINE OA Plus',
  async send(msg, cfg) {
    if (!cfg.lineToken) return { ok: false, channel: 'line', error: '尚未設定 Channel Access Token' };
    if (!msg.to.lineUserId) return { ok: false, skip: true, channel: 'line', error: '此參加者尚未綁定 LINE，已略過' };
    if (!isValidLineUserId(msg.to.lineUserId)) return { ok: false, skip: true, channel: 'line', error: '此參加者的 LINE ID 為模擬或無效資料（需透過 LINE 官方帳號完成綁定），已略過' };
    try {
      const res = await fetch(cfg.lineEndpoint || 'https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.lineToken}` },
        body: JSON.stringify({ to: msg.to.lineUserId, messages: [buildFlexMessage(msg)] }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return { ok: true, channel: 'line', providerId: res.headers.get('x-line-request-id') ?? undefined };
      return { ok: false, channel: 'line', error: `LINE API ${res.status}: ${(await res.text()).slice(0, 200)}` };
    } catch (e) {
      return { ok: false, channel: 'line', error: (e as Error).message };
    }
  },
  async test(cfg) {
    if (!cfg.lineToken) return { ok: false, message: '請先填寫 Channel Access Token' };
    try {
      const res = await fetch('https://api.line.me/v2/bot/info', {
        headers: { Authorization: `Bearer ${cfg.lineToken}` }, signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return { ok: false, message: `驗證失敗（HTTP ${res.status}），請確認 Token 是否正確` };
      const info = (await res.json()) as { displayName?: string; basicId?: string };
      return { ok: true, message: `連線成功：${info.displayName ?? ''} ${info.basicId ?? ''}`, basicId: info.basicId, displayName: info.displayName };
    } catch (e) {
      return { ok: false, message: `連線失敗：${(e as Error).message}` };
    }
  },
};
