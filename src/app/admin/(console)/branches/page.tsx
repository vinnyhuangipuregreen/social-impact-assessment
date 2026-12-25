import { listBranches } from '@/services/branches';
import { PageHeader } from '@/components/ui';
import { BranchManager } from './BranchManager';

export const metadata = { title: '分會帳號管理' };

export default async function BranchesPage({ searchParams }: { searchParams: { q?: string } }) {
  const branches = await listBranches();
  return (
    <>
      <PageHeader wideDesc title="分會帳號管理" desc="核發／重設分會登入驗證碼、啟用或停用分會。分會資料以「分會帳號_20261224」為準，活動歸屬於分會代碼。" />
      <BranchManager branches={branches} initialQ={searchParams.q ?? ''} />
    </>
  );
}
