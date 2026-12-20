import { getDashboard } from '@/services/analytics';
import { PageHeader } from '@/components/ui';
import { ParamsEditor } from './ParamsEditor';

export const metadata = { title: 'SROI 計算參數中心' };

export default async function ParametersPage() {
  const d = await getDashboard();
  return (
    <>
      <PageHeader title="SIA / SROI 計算參數中心" desc="正式公式待執行長確認前，可在此調整各項參數；右側即時預覽重算結果，儲存後全站 Dashboard 同步更新。" />
      <ParamsEditor initial={d.params} inputs={d.sroiInputs} />
    </>
  );
}
