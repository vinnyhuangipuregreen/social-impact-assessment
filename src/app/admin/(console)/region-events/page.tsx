import Link from 'next/link';
import { CalendarPlus, ChevronRight, Users } from 'lucide-react';
import { Empty, PageHeader, PhaseBadge } from '@/components/ui';
import { isOpenForGroup, listRegionEvents } from '@/services/group-reg';
import { fmtDate, fmtNum, taipeiDate } from '@/lib/util';
import { cn } from '@/lib/util';

export const metadata = { title: '督導區活動管理' };
export const dynamic = 'force-dynamic';

export default async function RegionEventsPage() {
  const events = await listRegionEvents();
  const today = taipeiDate();
  return (
    <>
      <PageHeader title="督導區活動管理" action={<Link href="/admin/region-events/new" className="btn-primary btn-sm min-h-[44px]"><CalendarPlus className="h-4 w-4" />新增活動</Link>} />
      {events.length === 0 ? (
        <Empty title="尚未建立督導區活動" desc="建立活動並設定團報期間後，督導區即可在前台「督導區團報專區」登入團報。"
          action={<Link href="/admin/region-events/new" className="btn-primary">新增第一場督導區活動</Link>} />
      ) : (
        <div className="grid gap-4">
          {events.map((e) => {
            const open = isOpenForGroup(e.info, today);
            const status = !e.info.active ? ['已停用', 'bg-red-50 text-red-700'] : open ? ['團報中', 'bg-sprout-50 text-sprout-700']
              : e.info.group_start > today ? ['尚未開始團報', 'bg-gold-50 text-gold-700'] : ['團報已結束', 'bg-gray-100 text-ink-mute'];
            return (
              <Link key={e.id} href={`/admin/region-events/${e.id}`} className="card group block p-5 transition hover:border-sprout">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-[20px] group-hover:text-forest">{e.name}<PhaseBadge phase={e.phase} /></h2>
                    <p className="mt-1 text-[15px] text-ink-mute">{e.id}・{e.type}・活動日期 {fmtDate(e.event_date)}・{e.location}</p>
                    <p className="mt-1 text-[15px] text-ink-soft">團報期間 {e.info.group_start ? `${fmtDate(e.info.group_start)}～${fmtDate(e.info.group_end)}` : '未設定'}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className={cn('badge', status[1])}>{status[0]}</span>
                    <span className="badge bg-forest-50 text-forest"><Users className="mr-1 h-4 w-4" />{fmtNum(e.regs)} 個督導區・{fmtNum(e.members)} 人</span>
                    <ChevronRight className="h-5 w-5 text-ink-mute" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
