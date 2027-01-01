'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Archive, BarChart3, CalendarPlus, Eye, Filter, Pencil, RotateCcw, Trash2, Users } from 'lucide-react';
import { Card, Empty, LockBadge, PhaseBadge, Progress } from '@/components/ui';
import { DeleteEventDialog } from '@/components/admin/DeleteEventDialog';
import { STAGES, STAGE_META } from '@/lib/types';
import { cn, fmtDate, fmtMoney, fmtNum } from '@/lib/util';
import { TW_CITIES, districtsOf } from '@/lib/tw-geo';
import { PHASE_CYCLE_OPTIONS } from '@/lib/event-types';
import type { RegionEventRow } from '@/services/group-reg';

type F = { region: string; phase: string; city: string; district: string };
export type RegionEventItem = RegionEventRow & { status: [string, string]; regNames: string[] };

/** 督導區活動管理：查詢（督導區、活動狀態、縣市、地區）＋瀏覽／修改／報表／刪除（同分會活動管理） */
export function RegionEventsBrowser({ events, regions, initial, archived = 0 }: { events: RegionEventItem[]; regions: string[]; initial: F; archived?: number }) {
  const router = useRouter();
  const path = usePathname();
  const [f, setF] = useState<F>(initial);
  const [del, setDel] = useState<RegionEventItem | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    const qs = p.toString();
    router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
  }, [f, path, router]);

  // 督導區：已團報的督導區標示場次
  const regionCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of events) for (const r of e.regNames) m.set(r, (m.get(r) ?? 0) + 1);
    return m;
  }, [events]);
  const regionOptions = useMemo(() => [...new Set([...regions, ...regionCount.keys()])], [regions, regionCount]);
  const cityCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of events) if (e.city) m.set(e.city, (m.get(e.city) ?? 0) + 1);
    return m;
  }, [events]);
  const districtCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of events) if (e.city === f.city && e.district) m.set(e.district, (m.get(e.district) ?? 0) + 1);
    return m;
  }, [events, f.city]);

  const filtered = useMemo(() => events.filter((e) =>
    (!f.region || e.regNames.includes(f.region)) &&
    (!f.phase || e.phase === f.phase) &&
    (!f.city || e.city === f.city) &&
    (!f.district || e.district === f.district)), [events, f]);

  const active = Object.values(f).some(Boolean);
  const activeCount = Object.values(f).filter(Boolean).length;
  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}
        className="card flex w-full items-center justify-between px-4 py-3 text-left font-bold text-forest md:hidden">
        <span className="flex items-center gap-2"><Filter className="h-4 w-4" />篩選條件{activeCount ? `（已套用 ${activeCount} 項）` : ''}</span>
        <span className="text-[14px] text-ink-mute">{showFilters ? '收合 ▲' : '展開 ▼'}</span>
      </button>
      <div className={cn('card gap-3 p-4 sm:grid-cols-2 md:grid lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]', showFilters ? 'grid' : 'hidden')}>
        <div>
          <label className="label" htmlFor="rf-region">督導區</label>
          <select id="rf-region" className="input min-h-[46px]" value={f.region} onChange={set('region')}>
            <option value="">全部督導區</option>
            {regionOptions.map((r) => <option key={r} value={r}>{r}{regionCount.get(r) ? `（${regionCount.get(r)}）` : ''}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="rf-phase">活動狀態（問卷週期）</label>
          <select id="rf-phase" className="input min-h-[46px]" value={f.phase} onChange={set('phase')}>
            <option value="">全部狀態</option>
            {PHASE_CYCLE_OPTIONS.map((o) => <option key={o.phase} value={o.phase}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="rf-city">縣市</label>
          <select id="rf-city" className="input min-h-[46px]" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value, district: '' })}>
            <option value="">全部縣市</option>
            {TW_CITIES.map((c) => <option key={c} value={c}>{c}{cityCount.get(c) ? `（${cityCount.get(c)}）` : ''}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="rf-district">地區</label>
          <select id="rf-district" className="input min-h-[46px]" value={f.district} onChange={set('district')} disabled={!f.city}>
            <option value="">{f.city ? '全部地區' : '請先選縣市'}</option>
            {districtsOf(f.city).map((d) => <option key={d} value={d}>{d}{districtCount.get(d) ? `（${districtCount.get(d)}）` : ''}</option>)}
          </select>
        </div>
        <div className="flex items-end sm:col-span-2 lg:col-span-1">
          <button className="btn-outline btn-sm min-h-[46px] w-full lg:w-auto lg:px-5" disabled={!active} onClick={() => setF({ region: '', phase: '', city: '', district: '' })}><RotateCcw className="h-4 w-4" />清除</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[15px] text-ink-soft"><Filter className="h-4 w-4" />共 {filtered.length} 場活動{active && `（全部 ${events.length} 場）`}</p>
        <div className="flex gap-2">
          <Link href="/admin/region-events/archive" className="btn-outline btn-sm"><Archive className="h-4 w-4" />封存區{archived ? `（${archived}）` : ''}</Link>
          <Link href="/admin/region-events/new" className="btn-primary btn-sm"><CalendarPlus className="h-4 w-4" />新增活動</Link>
        </div>
      </div>

      {events.length === 0 ? (
        <Empty title="尚未建立督導區活動" desc="建立活動並設定團報期間後，督導區即可在前台「督導區團報專區」登入團報。"
          action={<Link href="/admin/region-events/new" className="btn-primary">新增第一場督導區活動</Link>} />
      ) : filtered.length === 0 ? (
        <Empty title="沒有符合條件的活動" desc="請調整督導區、活動狀態、縣市或地區的篩選條件。" />
      ) : (
        <div className="grid gap-4">
          {filtered.map((e) => (
            <Card key={e.id} title={e.name}
              subtitle={`${e.id} · ${[e.city, e.district].filter(Boolean).join(' ') || e.location || '地點未填'} · ${e.type} · ${fmtDate(e.event_date)} · 投入 ${fmtMoney(e.budget)} · 團報期間 ${e.info.group_start ? `${fmtDate(e.info.group_start)}～${fmtDate(e.info.group_end)}` : '未設定'}`}
              action={<div className="flex flex-wrap items-center justify-end gap-2"><span className={cn('badge', e.status[1])}>{e.status[0]}</span><PhaseBadge phase={e.phase} /></div>}>
              <p className="mb-3 flex flex-wrap items-center gap-2 text-[15px] text-ink-soft">
                <span className="badge bg-forest-50 text-forest"><Users className="mr-1 h-4 w-4" />{fmtNum(e.regs)} 個督導區・{fmtNum(e.members)} 人</span>
                {e.regNames.length > 0 && <span className="line-clamp-1" title={e.regNames.join('、')}>{e.regNames.join('、')}</span>}
              </p>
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
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
                <Link href={`/admin/region-events/${e.id}`} className="btn-outline btn-sm"><Eye className="h-4 w-4" />瀏覽</Link>
                <Link href={`/admin/region-events/${e.id}/edit`} className="btn-outline btn-sm"><Pencil className="h-4 w-4" />修改</Link>
                <Link href={`/admin/region-events/${e.id}/report`} className="btn-primary btn-sm"><BarChart3 className="h-4 w-4" />報表</Link>
                <button type="button" onClick={() => setDel(e)} className="btn-outline btn-sm border-red-300 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" />刪除</button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {del && <DeleteEventDialog id={del.id} name={del.name} region responses={STAGES.reduce((a, s) => a + del.counts[s], 0)} onClose={() => setDel(null)} />}
    </div>
  );
}
