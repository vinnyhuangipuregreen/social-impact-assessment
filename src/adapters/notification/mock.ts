import type { NotificationDriver } from './index';

/** Mock / Log 驅動：不對外發送，只寫入推播日誌（開發與展示預設） */
export const mockDriver: NotificationDriver = {
  name: 'mock',
  label: 'Mock 模擬（只寫日誌）',
  async send(msg) {
    console.info(`[notify:mock] → ${msg.to.phoneMasked} ${msg.title}`);
    return { ok: true, channel: 'mock', providerId: `mock-${Date.now().toString(36)}` };
  },
  async test() {
    return { ok: true, message: 'Mock 模式正常：推播只會寫入日誌，不會真的發送。' };
  },
};
