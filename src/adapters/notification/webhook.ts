import type { NotificationDriver } from './index';

/** Webhook / Email 驅動：POST JSON 至自訂端點（可串 Make、n8n、Email 服務） */
export const webhookDriver: NotificationDriver = {
  name: 'webhook',
  label: 'Webhook / Email',
  async send(msg, cfg) {
    if (!cfg.webhookUrl) return { ok: false, channel: 'webhook', error: '尚未設定 Webhook URL' };
    try {
      const res = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'sia', ...msg }),
        signal: AbortSignal.timeout(8000),
      });
      return res.ok ? { ok: true, channel: 'webhook' } : { ok: false, channel: 'webhook', error: `HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, channel: 'webhook', error: (e as Error).message };
    }
  },
  async test(cfg) {
    if (!cfg.webhookUrl) return { ok: false, message: '請先填寫 Webhook URL' };
    try {
      const res = await fetch(cfg.webhookUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'sia', type: 'ping' }), signal: AbortSignal.timeout(8000),
      });
      return { ok: res.ok, message: res.ok ? `連線成功（HTTP ${res.status}）` : `端點回應 HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, message: `連線失敗：${(e as Error).message}` };
    }
  },
};
