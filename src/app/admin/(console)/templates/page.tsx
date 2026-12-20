import { listTemplates } from '@/services/templates';
import { PageHeader } from '@/components/ui';
import { TemplateList } from './TemplateList';
import { STAGES } from '@/lib/types';

export const metadata = { title: '問卷模板庫' };

export default async function TemplatesPage() {
  const tpls = await listTemplates();
  return (
    <>
      <PageHeader title="問卷模板庫" desc="以 JSON Schema 驅動的問卷引擎。活動建立時會凍結模板快照，之後修改模板不影響進行中的活動。" />
      <TemplateList items={tpls.map((t) => ({
        id: t.id, name: t.name, year: t.year, description: t.description, active: t.active, usage: t.usage, updated_at: t.updated_at,
        counts: STAGES.map((s) => t.schema.stages[s].common.length + t.schema.stages[s].general.length + t.schema.stages[s].cadre.length),
      }))} />
    </>
  );
}
