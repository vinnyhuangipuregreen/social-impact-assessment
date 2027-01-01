import { PageHeader } from '@/components/ui';
import { getSroiVersion, listSroiVersions, mappingTemplates } from '@/services/sroi';
import { typeRows } from '@/services/event-type-store';
import { SroiSettings } from './SroiSettings';

export const metadata = { title: '問卷參數設定' };
export const dynamic = 'force-dynamic';

export default async function ParametersPage({ searchParams }: { searchParams: { tab?: string } }) {
  const [v, versions, templates, types] = await Promise.all([getSroiVersion(), listSroiVersions(50), mappingTemplates(), typeRows()]);
  return (
    <>
      <PageHeader title="問卷參數設定"
        desc="設定「問卷模板管理」每一題、每個選項對應的 SROI 運算邏輯與成果參數。分會活動與督導區活動的報表依最新設定即時重算；每次變更都會先預覽影響，並保留變更歷程。" />
      <SroiSettings version={v.id} versionAt={v.created_at} initial={v.config} versions={versions} templates={templates}
        types={types.map((t) => ({ key: t.key, label: t.label }))} initialTab={searchParams.tab} />
    </>
  );
}
