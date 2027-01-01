import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { listArchives } from '@/services/archive';
import { ArchiveManager } from './ArchiveManager';

export const metadata = { title: '活動封存區' };
export const dynamic = 'force-dynamic';

export default async function ArchivePage() {
  const rows = await listArchives('branch');
  return (
    <>
      <Link href="/admin/events" className="mb-3 inline-flex items-center gap-1 text-[15px] font-bold text-forest hover:underline"><ArrowLeft className="h-4 w-4" />回分會活動管理</Link>
      <PageHeader title="活動封存區"
        desc="被刪除的活動會完整封存在這裡（活動資料、問卷填答、LINE 推播與週期紀錄）。可隨時復原，或永久刪除。" />
      <ArchiveManager rows={rows} />
    </>
  );
}
