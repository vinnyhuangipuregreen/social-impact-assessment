import { listRegionAccounts } from '@/services/region-accounts';
import { PageHeader } from '@/components/ui';
import { RegionManager } from './RegionManager';

export const dynamic = 'force-dynamic';
export const metadata = { title: '督導區帳號管理' };

export default async function RegionAccountsPage() {
  const regions = await listRegionAccounts();
  return (
    <>
      <PageHeader wideDesc title="督導區帳號管理" desc="以督導區代號為帳號，核發／重設督導區登入核發碼、啟用或停用督導區。督導區資料以「督導區帳號_20261224」為準。" />
      <RegionManager branches={regions} />
    </>
  );
}
