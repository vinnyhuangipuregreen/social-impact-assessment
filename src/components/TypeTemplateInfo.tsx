import { ClipboardCheck } from 'lucide-react';
import { CYCLE_LABEL, ROLE_OPTIONS } from '@/lib/event-types';
import { STAGES, stageCode } from '@/lib/types';

/** 依活動類型自動套用的問卷模板說明（前後台申請活動表單共用） */
export function TypeTemplateInfo({ type, locked }: { type: string; locked?: string }) {
  return (
    <div className="rounded-xl border-2 border-sprout/40 bg-sprout-50 p-4">
      <div className="flex items-center gap-2 font-bold text-forest"><ClipboardCheck className="h-5 w-5" />自動套用「{type || '—'}」問卷模板</div>
      {locked ? <p className="mt-1 text-[15px] text-ink-mute">{locked}</p> : (
        <>
          <p className="mt-1 text-[15px] text-ink-soft">系統會依活動類型帶入 4 個問卷週期，每個週期分「{ROLE_OPTIONS.map((r) => r.label).join('」與「')}」兩種版本：</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {STAGES.map((s) => <span key={s} className="rounded-full bg-white px-3 py-1 text-[14px] font-bold text-forest ring-1 ring-sprout/40">{stageCode(s)} {CYCLE_LABEL[s]}</span>)}
          </div>
        </>
      )}
    </div>
  );
}
