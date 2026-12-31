import Link from 'next/link';
import { CalendarPlus, ChevronRight } from 'lucide-react';
import { getBranchSession } from '@/lib/auth';
import { listEvents } from '@/services/events';
import { getSettings } from '@/services/settings';
import { DEMO_BRANCHES } from '@/services/bootstrap';
import { listEnabledBranchHints } from '@/services/branches';
import { Empty, PageHeader, PhaseBadge, Progress, StageChip } from '@/components/ui';
import { BranchLogin } from './BranchLogin';
import { BranchEventActions } from '@/components/BranchEventActions';
import { STAGES } from '@/lib/types';
import { fmtDate } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata = { title: '分會籌備專區' };

export default async function BranchPage() {
  const s = await getBranchSession();
  if (!s) {
    const settings = await getSettings();
    const demo = settings.demo_hints === 'true' ? await listEnabledBranchHints(DEMO_BRANCHES) : null;
    return (
      <div className="container-page py-10">
        <PageHeader eyebrow="BRANCH PORTAL" title="分會籌備專區" desc="活動開始報名籌備時，請先在此申請活動，系統會一次產生全套 4 階段問卷。" />
        <BranchLogin demo={demo} />
      </div>
    );
  }
  const events = await listEvents({ branchId: s.sub });
  return (
    <div className="container-page py-10">
      <PageHeader eyebrow="BRANCH PORTAL" title="分會籌備專區" desc="以下為本分會所有活動的問卷回收進度。"
        action={<Link href="/branch/events/new" className="btn-primary"><CalendarPlus className="h-5 w-5" />申請新活動</Link>} />
      {events.length === 0 ? (
        <Empty title="尚未申請任何活動" desc="點選「申請新活動」，填寫活動資訊後即可取得問卷連結與 QR Code。"
          action={<Link href="/branch/events/new" className="btn-primary">申請第一場活動</Link>} />
      ) : (
        <div className="grid gap-4">
          {events.map((e) => (
            <div key={e.id} className="card group p-5 transition hover:border-sprout">
              <Link href={`/branch/events/${e.id}`} className="block">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2"><PhaseBadge phase={e.phase} /><span className="text-[15px] text-ink-mute">{e.type} · {fmtDate(e.event_date)}</span></div>
                  <h3 className="mt-1 text-[21px] group-hover:text-forest">{e.name}</h3>
                </div>
                <ChevronRight className="h-6 w-6 text-ink-mute group-hover:text-forest" />
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                {STAGES.map((st) => {
                  const denom = st === 'T0' ? e.expected_count : e.counts.T0;
                  return (
                    <div key={st} className="rounded-xl bg-canvas p-3">
                      <div className="mb-2 flex items-center justify-between"><StageChip stage={st} active={e.stages[st].state !== 'locked'} /><span className="text-[15px] font-bold">{e.counts[st]} / {denom}</span></div>
                      <Progress value={e.counts[st]} max={denom} tone={st === 'T0' ? 'gold' : 'sprout'} />
                    </div>
                  );
                })}
              </div>
              </Link>
              <div className="mt-4 border-t border-line pt-4">
                <BranchEventActions id={e.id} name={e.name} responses={STAGES.reduce((a, st) => a + e.counts[st], 0)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
