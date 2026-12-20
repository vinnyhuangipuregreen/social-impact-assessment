import { listBranches } from '@/services/branches';
import { PageHeader } from '@/components/ui';
import { BranchManager } from './BranchManager';

export const metadata = { title: '分會帳號與聯絡人' };

export default async function BranchesPage({ searchParams }: { searchParams: { q?: string } }) {
  const branches = await listBranches();
  return (
    <>
      <PageHeader title="分會帳號與聯絡人" desc="核發／重設分會登入驗證碼、會長交接更換聯絡人。活動歸屬於分會代碼，交接不影響歷史活動。分會名稱與督導區請至「組織架構管理」維護。" />
      <BranchManager branches={branches} initialQ={searchParams.q ?? ''} />
    </>
  );
}
