import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { getPinBatch } from '@/services/pin-batch';
import { fmtDateTime, fmtNum } from '@/lib/util';
import { BatchDetail } from '../../../branches/pin-batches/[id]/BatchDetail';

export const dynamic = 'force-dynamic';
export const metadata = { title: '批次發送明細' };

export default async function RegionPinBatchDetailPage({ params }: { params: { id: string } }) {
  const r = await getPinBatch(params.id);
  if (!r || r.batch.kind !== 'region') notFound();
  const { batch: b, items } = r;
  return (
    <>
      <PageHeader title="批次發送明細"
        desc={`發送日期時間 ${fmtDateTime(b.created_at)}・發送筆數 ${fmtNum(b.total)}・${b.test_mode ? `測試模式（寄到 ${b.recipient}）` : '寄到各分會信箱'}`}
        action={<Link href="/admin/organization/pin-batches" className="btn-ghost btn-sm min-h-[44px]"><ArrowLeft className="h-4 w-4" />回歷程列表</Link>} />
      <BatchDetail items={items} kind="region" />
    </>
  );
}
