import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { getEvent } from '@/services/events';
import { branchOptions, responseCount } from '@/services/event-admin';
import { listTemplates } from '@/services/templates';
import { AdminEventForm } from '../../AdminEventForm';
import { typeLabels } from '@/services/event-type-store';

export const metadata = { title: '修改活動' };
export const dynamic = 'force-dynamic';

export default async function EditEvent({ params }: { params: { id: string } }) {
  const e = await getEvent(params.id);
  if (!e) notFound();
  if (e.id !== params.id) redirect(`/admin/events/${e.id}/edit`);
  if (e.scope === 'region') redirect(`/admin/region-events/${e.id}/edit`);
  const [branches, templates, responses, types] = await Promise.all([branchOptions(), listTemplates(false), responseCount(e.id), typeLabels()]);
  return (
    <>
      <PageHeader eyebrow={`分會活動管理 · ${e.id}`} title="修改活動" desc={e.name} />
      <AdminEventForm mode="edit" types={types} id={e.id} responses={responses} branches={branches}
        templates={templates.map((t) => ({ id: t.id, name: t.name, description: t.description, active: t.active }))}
        initial={{ branch_id: e.branch_id, name: e.name, type: e.type, event_date: e.event_date, expected_count: e.expected_count, budget: e.budget,
          city: e.city, district: e.district, description: e.description, template_id: e.template_id }} />
    </>
  );
}
