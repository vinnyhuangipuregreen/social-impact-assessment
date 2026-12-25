import { listRegionAccounts } from '@/services/region-accounts';
import { PageHeader } from '@/components/ui';
import { RegionManager } from './RegionManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: '督導區帳號管理' };

export default async function RegionAccountsPage() {
  const regions = await listRegionAccounts();
  return (
    <>
      <PageHeader title="督導區帳號管理" />
      <RegionManager branches={regions} />
    </>
  );
}
