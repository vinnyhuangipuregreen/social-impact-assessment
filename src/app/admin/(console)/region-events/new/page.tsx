import { PageHeader } from '@/components/ui';
import { listTemplates } from '@/services/templates';
import { RegionEventForm } from '../RegionEventForm';
import { typeLabels } from '@/services/event-type-store';

export const metadata = { title: '新增督導區活動' };
export const dynamic = 'force-dynamic';

export default async function NewRegionEvent() {
  const [templates, types] = await Promise.all([listTemplates(true), typeLabels()]);
  return (
    <>
      <PageHeader eyebrow="督導區活動管理" title="新增活動" desc="由後台替督導區建立活動。建立後自動產生 T0～T3 四份問卷連結與 QR Code。" />
      <RegionEventForm mode="create" types={types} templates={templates.map((t) => ({ id: t.id, name: t.name, description: t.description, active: t.active }))} />
    </>
  );
}
