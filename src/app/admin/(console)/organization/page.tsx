import { listOrganization, listOrgRegions } from '@/services/organization';
import { PageHeader } from '@/components/ui';
import { OrgManager } from './OrgManager';

export const metadata = { title: '組織架構管理' };

export default async function OrganizationPage() {
  const [regions, branches] = await Promise.all([listOrgRegions(), listOrganization({ includeInactive: true })]);
  return (
    <>
      <PageHeader eyebrow="ORGANIZATION" title="組織架構管理"
        desc="分會組織以「督導區 → 分會代碼 → 分會名稱」維護，並保留督導區核對狀態、培訓表別名與資料來源。活動一律歸屬於分會代碼，修改名稱或督導區不影響歷史活動。" />
      <OrgManager regions={regions} branches={branches} />
    </>
  );
}
