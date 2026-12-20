import type { NotifyDriverName } from '@/lib/types';

export interface NotifyMessage {
  to: { participantId: string; lineUserId: string | null; phoneMasked: string };
  title: string;
  body: string;
  url: string;
  eventName: string;
  stageLabel: string;
}

/** skip：收件人條件不符（例如尚未綁定有效 LINE），不呼叫外部 API，記為「略過」而非失敗 */
export interface NotifyResult { ok: boolean; providerId?: string; error?: string; channel: string; skip?: boolean }

export interface NotifyConfig {
  webhookUrl?: string;
  lineToken?: string;
  lineEndpoint?: string;
}

export interface NotificationDriver {
  name: NotifyDriverName;
  label: string;
  send(msg: NotifyMessage, cfg: NotifyConfig): Promise<NotifyResult>;
  test(cfg: NotifyConfig): Promise<{ ok: boolean; message: string; basicId?: string; displayName?: string }>;
}

export { buildFlexMessage } from './flex';

import { mockDriver } from './mock';
import { webhookDriver } from './webhook';
import { lineDriver } from './line';

export const DRIVERS: Record<NotifyDriverName, NotificationDriver> = {
  mock: mockDriver,
  webhook: webhookDriver,
  line: lineDriver,
};

export function getDriver(name: string | undefined): NotificationDriver {
  return DRIVERS[(name as NotifyDriverName) ?? 'mock'] ?? mockDriver;
}
