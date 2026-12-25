import { listBranches } from '@/services/branches';
import { PageHeader } from '@/components/ui';
import { BranchManager } from './BranchManager';

export const metadata = { title: '分會帳號管理' };

export default async function BranchesPage({ searchParams }: { searchParams: { q?: string } }) {
  const branches = await listBranches();
  return (
    <>
      <PageHeader title="分會帳號管理" />
      <BranchManager branches={branches} initialQ={searchParams.q ?? ''} />
    </>
  );
}
