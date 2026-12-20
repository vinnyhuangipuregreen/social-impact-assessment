import { publicSettings, recentAudit } from '@/services/settings';
import { listNotifications, notificationStats, buildMessage, lineBindingStats } from '@/services/notifications';
import { buildFlexMessage } from '@/adapters/notification';
import { dbMode } from '@/adapters/db';
import { PageHeader } from '@/components/ui';
import { SettingsPanel } from './SettingsPanel';
import { requestOrigin } from '@/lib/auth';

export const metadata = { title: '推播與系統設定' };

export default async function SettingsPage() {
  const [settings, stats, due, upcoming, recent, audit, lineStats] = await Promise.all([
    publicSettings(), notificationStats(),
    listNotifications({ scope: 'due', limit: 60 }), listNotifications({ scope: 'upcoming', limit: 30 }),
    listNotifications({ scope: 'all', limit: 40 }), recentAudit(25), lineBindingStats(),
  ]);
  const sample = due[0] ?? upcoming[0];
  const flex = sample ? buildFlexMessage(buildMessage(sample, 'Uxxxxxxxx')) : null;
  const env = {
    PHONE_HASH_SECRET: !!process.env.PHONE_HASH_SECRET,
    SESSION_SECRET: !!process.env.SESSION_SECRET,
    ADMIN_PASSWORD: !!process.env.ADMIN_PASSWORD,
    CRON_SECRET: !!process.env.CRON_SECRET,
    TURSO: dbMode() === 'turso',
    HTTPS: requestOrigin().startsWith('https://'),
  };
  return (
    <>
      <PageHeader title="LINE OA Plus 推播與系統設定" desc="切換推播通道、設定 LINE 金鑰、管理推播排程，並檢查資安與個資保護狀態。" />
      <SettingsPanel settings={settings} stats={stats} due={due} upcoming={upcoming} recent={recent} audit={audit} flex={flex} env={env} origin={requestOrigin()} lineStats={lineStats} />
    </>
  );
}
