import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { getEvent } from '@/services/events';
import { responseCount } from '@/services/event-admin';
import { getRegionEventInfo } from '@/services/group-reg';
import { listTemplates } from '@/services/templates';
import { RegionEventForm } from '../../RegionEventForm';
import { typeLabels } from '@/services/event-type-store';
import { listTypeSizes } from '@/services/type-sizes';
import { listTypeFees } from '@/services/group-fee';

export const metadata = { title: '修改督導區活動' };
export const dynamic = 'force-dynamic';

export default async function EditRegionEvent({ params }: { params: { id: string } }) {
  const e = await getEvent(params.id);
  if (!e) notFound();
  if (e.scope !== 'region') redirect(`/admin/events/${e.id}/edit`);
  const [templates, responses, info, types, typeSizes, typeFees] = await Promise.all([listTemplates(false), responseCount(e.id), getRegionEventInfo(e.id), typeLabels(), listTypeSizes(), listTypeFees()]);
  return (
    <>
      <PageHeader eyebrow={`督導區活動管理 · ${e.id}`} title="修改活動" desc={e.name} />
      <RegionEventForm mode="edit" types={types} typeSizes={typeSizes} typeFees={typeFees} id={e.id} responses={responses}
        templates={templates.map((t) => ({ id: t.id, name: t.name, description: t.description, active: t.active }))}
        initial={{ name: e.name, type: e.type, event_date: e.event_date, expected_count: e.expected_count, budget: e.budget,
          city: e.city, district: e.district, description: e.description, template_id: e.template_id,
          group_start: info.group_start, group_end: info.group_end, group_active: info.active, shuttle: info.shuttle, notes: info.notes, need_fee: info.need_fee, need_shirt: info.need_shirt }} />
    </>
  );
}
