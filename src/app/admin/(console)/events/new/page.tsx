import { PageHeader } from '@/components/ui';
import { branchOptions } from '@/services/event-admin';
import { listTemplates } from '@/services/templates';
import { AdminEventForm } from '../AdminEventForm';

export const metadata = { title: '新增活動' };
export const dynamic = 'force-dynamic';

export default async function NewEvent() {
  const [branches, templates] = await Promise.all([branchOptions(), listTemplates(true)]);
  return (
    <>
      <PageHeader eyebrow="分會活動管理" title="新增活動" desc="由後台替分會建立活動。建立後自動產生 T0～T3 四份問卷連結與 QR Code。" />
      <AdminEventForm mode="create" branches={branches}
        templates={templates.map((t) => ({ id: t.id, name: t.name, description: t.description, active: t.active }))} />
    </>
  );
}
