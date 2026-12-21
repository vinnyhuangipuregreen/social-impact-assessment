import { publicSettings } from '@/services/settings';
import { listNotifications, buildMessage, lineBindingStats } from '@/services/notifications';
import { buildFlexMessage } from '@/adapters/notification';
import { PageHeader } from '@/components/ui';
import { SettingsPanel } from './SettingsPanel';
import { requestOrigin } from '@/lib/auth';

export const metadata = { title: '推播系統設定' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const [settings, due, upcoming, lineStats] = await Promise.all([
    publicSettings(), listNotifications({ scope: 'due', limit: 1 }), listNotifications({ scope: 'upcoming', limit: 1 }), lineBindingStats(),
  ]);
  const sample = due[0] ?? upcoming[0];
  const flex = sample ? buildFlexMessage(buildMessage(sample, 'Uxxxxxxxx')) : null;
  return (
    <>
      <PageHeader title="推播系統設定" desc="切換推播通道、設定 LINE 金鑰與系統選項，並查看參加者 LINE 綁定狀態與推播訊息預覽。" />
      <SettingsPanel settings={settings} flex={flex} origin={requestOrigin()} lineStats={lineStats} />
    </>
  );
}
