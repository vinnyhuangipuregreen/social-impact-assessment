import Link from 'next/link';
import { CalendarDays, ChevronRight, Users } from 'lucide-react';
import { getRegionSession } from '@/lib/auth';
import { listOpenRegionEvents } from '@/services/group-reg';
import { all } from '@/adapters/db';
import { Empty, PageHeader } from '@/components/ui';
import { LogoutButton } from '@/components/ClientBits';
import { RegionLogin } from './RegionLogin';
import { fmtDate, fmtDateTime } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata = { title: '督導區團報專區' };

export default async function RegionPortal({ searchParams }: { searchParams: { saved?: string } }) {
  const s = await getRegionSession();
  if (!s) {
    return (
      <div className="container-page py-10">
        <PageHeader eyebrow="REGION PORTAL" title="督導區團報專區" desc="督導區活動開放團報時，請在此登入並填寫團報名單。" />
        <RegionLogin />
      </div>
    );
  }
  const events = await listOpenRegionEvents();
  const mine = await all<{ event_id: string; members: number; updated_at: string }>(
    `SELECT g.event_id, (SELECT COUNT(*) FROM sia_group_members m WHERE m.reg_id = g.id) AS members, g.updated_at FROM sia_group_regs g WHERE g.region_id = ?`, [s.sub]);
  const byEvent = new Map(mine.map((m) => [m.event_id, m]));
  return (
    <div className="container-page py-10">
      <PageHeader eyebrow="REGION PORTAL" title="督導區團報專區" desc={`${s.code} ${s.name}｜以下為目前開放團報的督導區活動。`}
        action={<LogoutButton endpoint="/api/v1/auth/region" to="/region" />} />
      {searchParams.saved && <div className="mb-5 rounded-xl bg-sprout-50 px-4 py-3 font-bold text-[#2F5203]">團報已送出（{searchParams.saved} 位）。團報期間內可隨時回來修改。</div>}
      {events.length === 0 ? (
        <Empty title="目前沒有開放團報的活動" desc="活動開放團報後會顯示在這裡。" />
      ) : (
        <div className="grid gap-4">
          {events.map((e) => {
            const m = byEvent.get(e.id);
            return (
              <Link key={e.id} href={`/region/events/${e.id}`} className="card group block p-5 transition hover:border-sprout">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-[20px] group-hover:text-forest">{e.name}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink-mute">
                      <span className="flex items-center gap-1"><CalendarDays className="h-4 w-4" />活動日期 {fmtDate(e.event_date)}</span>
                      <span>{e.location}</span>
                      <span>團報期間 {fmtDate(e.info.group_start)}～{fmtDate(e.info.group_end)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {m ? <span className="badge bg-sprout-50 text-sprout-700"><Users className="mr-1 h-4 w-4" />已團報 {m.members} 位・{fmtDateTime(m.updated_at)}</span>
                      : <span className="badge bg-gold-50 text-gold-700">尚未團報</span>}
                    <span className="btn-primary btn-sm">{m ? '修改團報' : '開始團報'}<ChevronRight className="h-4 w-4" /></span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
