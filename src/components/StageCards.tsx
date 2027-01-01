import { ArrowRight, BellRing, ClipboardList, QrCode } from 'lucide-react';
import { STAGE_META, STAGES, type Stage } from '@/lib/types';
import { cn, fmtNum } from '@/lib/util';

const STAGE_ICON = [ClipboardList, QrCode, BellRing, BellRing];
const STAGE_TONE = ['bg-gold', 'bg-sprout', 'bg-forest', 'bg-forest-900'];

/** T0～T3 四階段卡片與累計回收份數（前台首頁與後台總覽共用；後台依呈現範圍計算） */
export function StageCards({ funnel, className, showCount = true }: { funnel: { stage: Stage; count: number }[]; className?: string; showCount?: boolean }) {
  return (
    <ol className={cn('grid gap-4 md:grid-cols-4', className)}>
      {STAGES.map((s, i) => {
        const Icon = STAGE_ICON[i];
        const f = funnel.find((x) => x.stage === s);
        return (
          <li key={s} className="card relative p-6">
            <div className={`mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl text-white ${STAGE_TONE[i]}`}>
              <Icon className="h-7 w-7" />
            </div>
            <div className="text-[15px] font-black tracking-widest text-gold-700">{s}</div>
            <h3 className="mt-1 text-[20px]">{STAGE_META[s].label.replace(`${s} `, '')}</h3>
            <p className="mt-2 text-[16px] text-ink-soft">{STAGE_META[s].desc}</p>
            {showCount && <div className="mt-4 border-t border-line pt-3 text-[15px] text-ink-mute">累計回收 <b className="text-forest">{fmtNum(f?.count ?? 0)}</b> 份</div>}
            {i < 3 && <ArrowRight className="absolute -right-5 top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 rounded-full bg-white p-1 text-sprout shadow md:block" />}
          </li>
        );
      })}
    </ol>
  );
}
