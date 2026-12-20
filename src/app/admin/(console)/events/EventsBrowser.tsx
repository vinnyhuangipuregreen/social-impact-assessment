'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Filter, RotateCcw } from 'lucide-react';
import type { EventWithStats } from '@/services/events';
import { Card, Empty, LockBadge, PhaseBadge, Progress } from '@/components/ui';
import { PHASE_LABEL, STAGES, STAGE_META, type EventPhase } from '@/lib/types';
import { fmtDate, fmtMoney } from '@/lib/util';

type F = { region: string; code: string; name: string; phase: string };

export function EventsBrowser({ events, regions, initial }: { events: EventWithStats[]; regions: string[]; initial: F }) {
  const router = useRouter();
  const path = usePathname();
  const [f, setF] = useState<F>(initial);

  // 篩選條件同步到網址，方便分享與重新整理後保留
  useEffect(() => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    const qs = p.toString();
    router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
  }, [f, path, router]);

  // 有辦活動的督導區排前面，其餘督導區也可選
  const regionOptions = useMemo(() => {
    const withEvents = [...new Set(events.map((e) => e.region_name ?? ''))].filter(Boolean);
    return [...withEvents, ...regions.filter((r) => !withEvents.includes(r))];
  }, [events, regions]);
  const withEventCount = useMemo(() => new Set(events.map((e) => e.region_name)).size, [events]);

  // 依目前督導區提供分會代碼、名稱的建議清單
  const branchOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of events) if (!f.region || e.region_name === f.region) m.set(e.branch_code ?? '', e.branch_name ?? '');
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [events, f.region]);

  const filtered = useMemo(() => {
    const code = f.code.trim().toUpperCase();
    const name = f.name.trim();
    return events.filter((e) =>
      (!f.region || e.region_name === f.region) &&
      (!code || (e.branch_code ?? '').toUpperCase().startsWith(code)) &&
      (!name || (e.branch_name ?? '').includes(name)) &&
      (!f.phase || e.phase === f.phase));
  }, [events, f]);

  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const active = Object.values(f).some(Boolean);

  return (
    <div className="space-y-4">
      <div className="card grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1.2fr_1fr_auto]">
        <div>
          <label className="label" htmlFor="f-region">督導區</label>
          <select id="f-region" className="input min-h-[46px]" value={f.region} onChange={(e) => setF({ ...f, region: e.target.value, code: '', name: '' })}>
            <option value="">全部督導區</option>
            {regionOptions.map((r, i) => <option key={r} value={r}>{r}{i >= withEventCount ? '（尚無活動）' : ''}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-code">分會代碼</label>
          <input id="f-code" className="input min-h-[46px] font-mono uppercase" list="f-code-list" placeholder="例如 A101" maxLength={4} value={f.code} onChange={set('code')} />
          <datalist id="f-code-list">{branchOptions.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="f-name">分會名稱</label>
          <input id="f-name" className="input min-h-[46px]" list="f-name-list" placeholder="輸入部分名稱，如 花蓮" value={f.name} onChange={set('name')} />
          <datalist id="f-name-list">{branchOptions.map(([c, n]) => <option key={c} value={n}>{c}</option>)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="f-phase">活動狀態</label>
          <select id="f-phase" className="input min-h-[46px]" value={f.phase} onChange={set('phase')}>
            <option value="">全部狀態</option>
            {(Object.keys(PHASE_LABEL) as EventPhase[]).map((p) => <option key={p} value={p}>{PHASE_LABEL[p]}</option>)}
          </select>
        </div>
        <div className="flex items-end">
          <button className="btn-outline btn-sm min-h-[46px] w-full" disabled={!active} onClick={() => setF({ region: '', code: '', name: '', phase: '' })}><RotateCcw className="h-4 w-4" />清除</button>
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-[15px] text-ink-soft"><Filter className="h-4 w-4" />共 {filtered.length} 場活動{active && `（全部 ${events.length} 場）`}</p>

      {filtered.length === 0 ? (
        <Empty title="沒有符合條件的活動" desc="請調整督導區、分會代碼或分會名稱的篩選條件。" />
      ) : (
        <div className="grid gap-4">
          {filtered.map((e) => (
            <Card key={e.id} className="scroll-mt-24" title={<span id={e.id}>{e.name}</span>}
              subtitle={`${e.id} · ${e.region_name} / ${e.branch_code} ${e.branch_name} · ${e.type} · ${fmtDate(e.event_date)} · 投入 ${fmtMoney(e.budget)} · 模板 ${e.template_name ?? ''}`}
              action={<PhaseBadge phase={e.phase} />}>
              <div className="grid gap-3 md:grid-cols-4">
                {STAGES.map((s) => {
                  const denom = s === 'T0' ? e.expected_count : e.counts.T0;
                  return (
                    <div key={s} className="rounded-xl bg-canvas p-3">
                      <div className="flex items-center justify-between"><b className="text-[15px]">{STAGE_META[s].label}</b><LockBadge state={e.stages[s].state} /></div>
                      <div className="my-2 text-[14px] text-ink-mute">{e.stages[s].opensOn ? `${fmtDate(e.stages[s].opensOn!)} 起` : '報名即填'}</div>
                      <Progress value={e.counts[s]} max={denom} tone={s === 'T0' ? 'gold' : 'sprout'} />
                      <div className="mt-1 flex justify-between text-[14px]"><span>{e.counts[s]} / {denom}</span><Link className="font-bold text-forest hover:underline" href={`/survey/${e.id}/${s}`} target="_blank">開啟問卷</Link></div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
