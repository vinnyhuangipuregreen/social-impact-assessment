import { lineGuideInfo, publicSettings } from '@/services/settings';
import { listNotifications, buildMessage, lineBindingStats } from '@/services/notifications';
import { buildFlexMessage } from '@/adapters/notification';
import { PageHeader } from '@/components/ui';
import { SettingsPanel } from './SettingsPanel';
import { requestOrigin } from '@/lib/auth';
import { mailConfigured, mailSender } from '@/adapters/mail';
import { DEFAULT_MAIL_TEST_TO } from '@/services/mail-notify';

export const metadata = { title: '推播系統設定' };
export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const [settings, due, upcoming, lineStats, lineGuide] = await Promise.all([
    publicSettings(), listNotifications({ scope: 'due', limit: 1 }), listNotifications({ scope: 'upcoming', limit: 1 }), lineBindingStats(), lineGuideInfo(),
  ]);
  const sample = due[0] ?? upcoming[0];
  const flex = sample ? buildFlexMessage(buildMessage(sample, 'Uxxxxxxxx')) : null;
  return (
    <>
      <PageHeader title="推播系統設定" desc="切換推播通道、設定 LINE 金鑰、Email 通知與系統選項，並查看參加者 LINE 綁定狀態與推播訊息預覽。" />
      <SettingsPanel settings={{ mail_test_mode: 'true', mail_test_to: DEFAULT_MAIL_TEST_TO, mail_from_name: 'SIA 社會影響力評估',
        region_mail_test_mode: 'true', region_mail_test_to: DEFAULT_MAIL_TEST_TO, region_mail_from_name: 'SIA 社會影響力評估', ...settings }} flex={flex} origin={requestOrigin()} lineStats={lineStats} lineGuide={lineGuide}
        mail={{ configured: mailConfigured(), sender: mailSender() }} />
    </>
  );
}
