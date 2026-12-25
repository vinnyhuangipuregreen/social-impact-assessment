import Link from 'next/link';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { listPinBatches } from '@/services/pin-batch';
import { fmtDateTime, fmtNum } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata = { title: '督導區批次發送核發碼歷程' };

export default async function RegionPinBatchesPage() {
  const batches = await listPinBatches('region');
  return (
    <>
      <PageHeader title="督導區批次發送核發碼歷程" desc="每次督導區「批次發送核發碼」的紀錄。按「詳細資訊」查看每個督導區的發送明細。"
        action={<Link href="/admin/organization" className="btn-ghost btn-sm min-h-[44px]"><ArrowLeft className="h-4 w-4" />回督導區帳號管理</Link>} />
      <div className="rtable-wrap card overflow-x-auto">
        <table className="table-base rtable min-w-[760px]">
          <thead><tr><th>發送日期時間</th><th className="text-right">發送筆數</th><th>結果</th><th>收件者</th><th></th></tr></thead>
          <tbody>
            {batches.map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap tabular-nums font-bold">{fmtDateTime(b.created_at)}</td>
                <td className="text-right tabular-nums font-bold">{fmtNum(b.total)}</td>
                <td className="whitespace-nowrap text-[14px]">
                  <span className="text-sprout-700">成功 {fmtNum(b.sent)}</span>
                  {b.failed > 0 && <span className="ml-2 text-red-700">失敗 {fmtNum(b.failed)}</span>}
                  {b.pending > 0 && <span className="ml-2 text-gold-700">未完成 {fmtNum(b.pending)}</span>}
                </td>
                <td className="whitespace-nowrap text-[14px] text-ink-soft">{b.test_mode ? `測試信箱 ${b.recipient}` : '各分會信箱'}</td>
                <td className="text-right"><Link href={`/admin/organization/pin-batches/${b.id}`} className="btn-ghost btn-sm whitespace-nowrap">詳細資訊<ChevronRight className="h-4 w-4" /></Link></td>
              </tr>
            ))}
            {batches.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-ink-mute">還沒有批次發送紀錄</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
