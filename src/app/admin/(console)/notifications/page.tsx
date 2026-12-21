import { recentAudit } from '@/services/settings';
import { listNotifications, notificationStats } from '@/services/notifications';
import { dbMode } from '@/adapters/db';
import { PageHeader } from '@/components/ui';
import { requestOrigin } from '@/lib/auth';
import { SchedulePanel } from './SchedulePanel';

export const metadata = { title: '推播發送排程' };
export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  const [stats, due, upcoming, recent, audit] = await Promise.all([
    notificationStats(),
    listNotifications({ scope: 'due', limit: 60 }), listNotifications({ scope: 'upcoming', limit: 30 }),
    listNotifications({ scope: 'all', limit: 40 }), recentAudit(25),
  ]);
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
      <PageHeader title="推播發送排程" desc="管理到期待發、未來排程與發送日誌，可搜尋與單筆發送；並檢查資安狀態與稽核日誌。" />
      <SchedulePanel stats={stats} due={due} upcoming={upcoming} recent={recent} audit={audit} env={env} origin={requestOrigin()} />
    </>
  );
}
