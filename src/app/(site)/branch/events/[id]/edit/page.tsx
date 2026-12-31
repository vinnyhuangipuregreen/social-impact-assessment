import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getBranchSession } from '@/lib/auth';
import { getEvent } from '@/services/events';
import { responseCount } from '@/services/event-admin';
import { typeLabels } from '@/services/event-type-store';
import { PageHeader } from '@/components/ui';
import { taipeiDate } from '@/lib/util';
import { EventForm } from '../../new/EventForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: '修改活動' };

export default async function BranchEditEvent({ params }: { params: { id: string } }) {
  const s = await getBranchSession();
  if (!s) redirect('/branch');
  const e = await getEvent(params.id);
  if (e && e.id !== params.id) redirect(`/branch/events/${e.id}/edit`);
  if (!e || e.branch_id !== s.sub || e.scope === 'region') notFound();
  const [responses, types] = await Promise.all([responseCount(e.id), typeLabels()]);
  return (
    <div className="container-page max-w-4xl py-10">
      <Link href={`/branch/events/${e.id}`} className="btn-ghost btn-sm mb-4"><ArrowLeft className="h-4 w-4" />回到活動內容</Link>
      <PageHeader eyebrow={e.id} title="修改活動" desc={e.name} />
      <EventForm mode="edit" id={e.id} today={taipeiDate()} types={types} responses={responses}
        initial={{ name: e.name, type: e.type, event_date: e.event_date, expected_count: e.expected_count, budget: e.budget, city: e.city, district: e.district, description: e.description }} />
    </div>
  );
}
