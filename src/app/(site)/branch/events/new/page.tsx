import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { listTemplates } from '@/services/templates';
import { PageHeader, Notice } from '@/components/ui';
import { EventForm } from './EventForm';
import { typeLabels } from '@/services/event-type-store';
import { taipeiDate } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata = { title: '申請新活動' };

export default async function NewEventPage() {
  const [tpls, types] = await Promise.all([listTemplates(true), typeLabels()]);
  return (
    <div className="container-page max-w-4xl py-10">
      <Link href="/branch" className="btn-ghost btn-sm mb-4"><ArrowLeft className="h-4 w-4" />回到分會籌備專區</Link>
      <PageHeader title="申請新活動" desc="填寫完成後，系統會立即產生 T0 報名表（含基線問卷）、T1 現場 QR Code，以及 T2、T3 追蹤問卷。" />
      {tpls.length ? <EventForm today={taipeiDate()} types={types} />
        : <Notice tone="warn">目前沒有啟用中的問卷模板，請聯繫總會管理員。</Notice>}
    </div>
  );
}
