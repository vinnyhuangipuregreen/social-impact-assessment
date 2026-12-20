import { getLifecycle } from '@/services/lifecycle';
import { one } from '@/adapters/db';
import { PageHeader } from '@/components/ui';
import { taipeiDate } from '@/lib/util';
import { LifecycleEditor } from './LifecycleEditor';

export const metadata = { title: '問卷週期設定' };
export const dynamic = 'force-dynamic';

export default async function LifecyclePage() {
  const c = await getLifecycle();
  const p = await one<{ n: number }>("SELECT COUNT(*) AS n FROM sia_notifications WHERE status = 'pending'");
  return (
    <>
      <PageHeader title="四階段問卷週期設定"
        desc="設定 T0～T3 每個問卷「活動後第幾天開放、第幾天截止」與名稱。儲存後，前台首頁、分會專區、問卷解鎖與 LINE 推播時間全部同步更新。" />
      <LifecycleEditor initial={c} today={taipeiDate()} pending={Number(p?.n ?? 0)} />
    </>
  );
}
