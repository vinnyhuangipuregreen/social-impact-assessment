'use client';
import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { fmtDateTime } from '@/lib/util';
import type { SroiVersionRow } from '@/services/sroi';
import { AffectedView, ChangeList } from './SroiSettings';

export function HistoryTab({ versions }: { versions: SroiVersionRow[] }) {
  const [open, setOpen] = useState<number | null>(versions[0]?.id ?? null);
  return (
    <section className="card p-5">
      <h2 className="mb-1 text-[19px]">變更歷程</h2>
      <p className="mb-4 text-[14px] text-ink-mute">每次儲存都會保存修改人、時間、原因、逐欄修改前後值，以及受影響的問卷模板題目與活動 SROI 前後變化。紀錄不可刪改。</p>
      <div className="space-y-2">
        {versions.map((v) => {
          const isOpen = open === v.id;
          return (
            <div key={v.id} className="rounded-2xl border border-line">
              <button className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left" onClick={() => setOpen(isOpen ? null : v.id)} aria-expanded={isOpen}>
                <span className="rounded-full bg-forest px-2.5 py-0.5 text-[13px] font-bold text-white">第 {v.id} 版</span>
                <span className="tabular-nums text-[14px]">{fmtDateTime(v.created_at)}</span>
                <span className="text-[14px] text-ink-mute">{v.actor}</span>
                <span className="min-w-[200px] flex-1 font-bold">{v.reason || '—'}</span>
                <span className="text-[13px] text-ink-mute">{v.changes.length} 項變更・{v.affected.templates.length} 份模板・{v.affected.events.length} 場活動</span>
                {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {isOpen && <div className="border-t border-line px-4 py-4"><ChangeList changes={v.changes} /><AffectedView affected={v.affected} /></div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
