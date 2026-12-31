import Link from 'next/link';
import { HandCoins, IdCard, Shirt, Tags } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { cn } from '@/lib/util';
import { listTitles } from '@/services/group-titles';
import { GroupFeePanel } from './GroupFeePanel';
import { TitleManager } from './TitleManager';
import { EventTypeManager } from './EventTypeManager';
import { listEventTypes } from '@/services/event-types';
import { SizeManager } from './SizeManager';
import { listTypeSizes } from '@/services/type-sizes';
import { listTypeFees } from '@/services/group-fee';

export const metadata = { title: '參數設定' };
export const dynamic = 'force-dynamic';

const TABS = [
  { key: 'types', label: '活動類型', icon: Tags },
  { key: 'titles', label: '佛光會職稱', icon: IdCard },
  { key: 'fee', label: '功德金', icon: HandCoins },
  { key: 'sizes', label: '活動服尺寸', icon: Shirt },
] as const;

export default async function ConfigPage({ searchParams }: { searchParams: { tab?: string; type?: string } }) {
  const tab = TABS.some((t) => t.key === searchParams.tab) ? searchParams.tab : 'types';
  const titles = tab === 'titles' ? await listTitles() : [];
  const types = tab === 'types' ? await listEventTypes() : [];
  const sizes = tab === 'sizes' ? await listTypeSizes() : [];
  const fees = tab === 'fee' ? await listTypeFees() : [];
  return (
    <>
      <PageHeader title="參數設定" desc="活動類型、佛光會職稱，以及各活動類型的功德金（匯款帳號格式、單筆金額）與活動服尺寸。" />
      <div role="tablist" aria-label="參數設定" className="mb-5 flex gap-1 overflow-x-auto border-b border-line sm:gap-2">
        {TABS.map(({ key, label, icon: Icon }) => (
          <Link key={key} role="tab" aria-selected={tab === key} href={`/admin/config?tab=${key}`} scroll={false}
            className={cn('-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-[3px] px-3 py-3 sm:px-4 text-[16px] font-bold transition',
              tab === key ? 'border-forest text-forest' : 'border-transparent text-ink-mute hover:text-forest')}>
            <Icon className="h-5 w-5" />{label}
          </Link>
        ))}
      </div>
      {tab === 'types' ? <EventTypeManager initial={types} /> : tab === 'fee'
        ? <GroupFeePanel types={fees.map((t) => ({ key: t.key, label: t.label, configured: !!t.fee }))} initialKey={fees.some((t) => t.key === searchParams.type) ? searchParams.type! : ''} /> : tab === 'sizes'
        ? <SizeManager types={sizes} initialKey={sizes.some((t) => t.key === searchParams.type) ? searchParams.type! : ''} /> : <TitleManager initial={titles} />}
    </>
  );
}
