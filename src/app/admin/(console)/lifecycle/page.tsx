import { currentVersion, listLifecycleHistory } from '@/services/lifecycle';
import { one } from '@/adapters/db';
import { PageHeader } from '@/components/ui';
import { taipeiDate } from '@/lib/util';
import { LifecycleEditor } from './LifecycleEditor';
import { LifecycleHistory } from './LifecycleHistory';

export const metadata = { title: '問卷週期設定' };
export const dynamic = 'force-dynamic';

export default async function LifecyclePage() {
  const [cur, history] = await Promise.all([currentVersion(), listLifecycleHistory()]);
  const p = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sia_notifications WHERE status = 'pending'");
  return (
    <>
      <PageHeader title="四階段問卷週期設定"
        desc="設定 T-1～T2 每個問卷「活動後第幾天開放、第幾天截止」與名稱。儲存後產生新版本：尚未結案的活動會一起套用新週期，已結案的活動保留原本的週期。" />
      <LifecycleEditor key={cur.version} initial={cur.config} version={cur.version} updatedAt={cur.updatedAt} today={taipeiDate()} pending={Number(p?.n ?? 0)} />
      <LifecycleHistory history={history} current={cur.version} />
    </>
  );
}
