import { listGroups } from '@/services/groups';
import { PageHeader } from '@/components/ui';
import { GroupManager } from './GroupManager';

export const metadata = { title: '團體管理' };
export const dynamic = 'force-dynamic';

export default async function GroupsPage() {
  const groups = await listGroups();
  return (
    <>
      <PageHeader title="團體管理" />
      <GroupManager groups={groups} />
    </>
  );
}
