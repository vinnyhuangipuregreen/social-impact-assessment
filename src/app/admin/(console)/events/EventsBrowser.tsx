'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Archive, BarChart3, Eye, Pencil, Plus, Trash2, Filter, RotateCcw } from 'lucide-react';
import type { EventWithStats } from '@/services/events';
import { Card, Empty, LockBadge, PhaseBadge, Progress } from '@/components/ui';
import { DeleteEventDialog } from '@/components/admin/DeleteEventDialog';
import { PHASE_LABEL, STAGES, STAGE_META, type EventPhase } from '@/lib/types';
import { cn, fmtDate, fmtMoney } from '@/lib/util';
import { TW_CITIES, districtsOf } from '@/lib/tw-geo';
import { PHASE_CYCLE_OPTIONS } from '@/lib/event-types';

type F = { region: string; code: string; name: string; city: string; district: string; phase: string };

const ZH_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function zhToNum(t: string) {
  if (t === '十') return 10;
  if (t.startsWith('十')) return 10 + (ZH_NUM[t[1]] ?? 0);
  if (t.length === 2 && t[1] === '十') return (ZH_NUM[t[0]] ?? 0) * 10;
  if (t.length === 3 && t[1] === '十') return (ZH_NUM[t[0]] ?? 0) * 10 + (ZH_NUM[t[2]] ?? 0);
  return ZH_NUM[t] ?? 0;
}
// 督導區排序鍵：「第一區」→「第001區」，數字補零，讓第十區排在第九區之後
function regionSortKey(name: string) {
  return name.replace(/第([一二三四五六七八九十]+)區/g, (_, n: string) => `第${String(zhToNum(n)).padStart(3, '0')}區`)
    .replace(/(\d+)/g, (d) => d.padStart(3, '0'));
}

export function EventsBrowser({ events, regions, initial, archived = 0 }: { events: EventWithStats[]; regions: string[]; initial: F; archived?: number }) {
  const router = useRouter();
  const path = usePathname();
  const [f, setF] = useState<F>(initial);
  const [del, setDel] = useState<EventWithStats | null>(null);

  // 篩選條件同步到網址，方便分享與重新整理後保留
  useEffect(() => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    const qs = p.toString();
    router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
  }, [f, path, router]);

  // 有辦活動的督導區排前面，其餘督導區也可選
  const regionOptions = useMemo(() => {
    // 依名稱排序；「第一區、第二區…第十區」按數字順序排列
    const all = [...new Set([...regions, ...events.map((e) => e.region_name ?? '')])].filter(Boolean);
    return all.sort((a, b) => regionSortKey(a).localeCompare(regionSortKey(b), 'zh-Hant-TW'));
  }, [events, regions]);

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
      (!f.city || e.city === f.city) &&
      (!f.district || e.district === f.district) &&
      (!f.phase || e.phase === f.phase));
  }, [events, f]);

  // 督導區：有活動的標示場次數，沒有活動的不加註
  const regionCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of events) if (e.region_name) m.set(e.region_name, (m.get(e.region_name) ?? 0) + 1);
    return m;
  }, [events]);

  // 縣市：有活動的排前面並標示場次；地區：依所選縣市連動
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

  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const active = Object.values(f).some(Boolean);
  const activeCount = Object.values(f).filter(Boolean).length;
  const [showFilters, setShowFilters] = useState(false); // 手機版：篩選條件預設收合

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}
        className="card flex w-full items-center justify-between px-4 py-3 text-left font-bold text-forest md:hidden">
        <span className="flex items-center gap-2"><Filter className="h-4 w-4" />篩選條件{activeCount ? `（已套用 ${activeCount} 項）` : ''}</span>
        <span className="text-[14px] text-ink-mute">{showFilters ? '收合 ▲' : '展開 ▼'}</span>
      </button>
      <div className={cn('card gap-3 p-4 sm:grid-cols-2 md:grid lg:grid-cols-4', showFilters ? 'grid' : 'hidden')}>
        <div>
          <label className="label" htmlFor="f-region">督導區</label>
          <select id="f-region" className="input min-h-[46px]" value={f.region} onChange={(e) => setF({ ...f, region: e.target.value, code: '', name: '' })}>
            <option value="">全部督導區</option>
            {regionOptions.map((r) => <option key={r} value={r}>{r}{regionCount.get(r) ? `（${regionCount.get(r)}）` : ''}</option>)}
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
          <label className="label" htmlFor="f-phase">活動狀態（問卷週期）</label>
          <select id="f-phase" className="input min-h-[46px]" value={f.phase} onChange={set('phase')}>
            <option value="">全部狀態</option>
            {PHASE_CYCLE_OPTIONS.map((o) => <option key={o.phase} value={o.phase}>{o.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-city">縣市</label>
          <select id="f-city" className="input min-h-[46px]" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value, district: '' })}>
            <option value="">全部縣市</option>
            {TW_CITIES.map((c) => <option key={c} value={c}>{c}{cityCount.get(c) ? `（${cityCount.get(c)}）` : ''}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-district">地區</label>
          <select id="f-district" className="input min-h-[46px]" value={f.district} onChange={set('district')} disabled={!f.city}>
            <option value="">{f.city ? '全部地區' : '請先選縣市'}</option>
            {districtsOf(f.city).map((d) => <option key={d} value={d}>{d}{districtCount.get(d) ? `（${districtCount.get(d)}）` : ''}</option>)}
          </select>
        </div>
        <div className="flex items-end lg:col-start-4">
          <button className="btn-outline btn-sm min-h-[46px] w-full" disabled={!active} onClick={() => setF({ region: '', code: '', name: '', city: '', district: '', phase: '' })}><RotateCcw className="h-4 w-4" />清除</button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[15px] text-ink-soft"><Filter className="h-4 w-4" />共 {filtered.length} 場活動{active && `（全部 ${events.length} 場）`}</p>
        <div className="flex gap-2">
          <Link href="/admin/events/archive" className="btn-outline btn-sm"><Archive className="h-4 w-4" />封存區{archived ? `（${archived}）` : ''}</Link>
          <Link href="/admin/events/new" className="btn-primary btn-sm"><Plus className="h-4 w-4" />新增活動</Link>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Empty title="沒有符合條件的活動" desc="請調整督導區、分會、縣市或地區的篩選條件。" />
      ) : (
        <div className="grid gap-4">
          {filtered.map((e) => (
            <Card key={e.id} className="scroll-mt-24" title={<span id={e.id}>{e.name}</span>}
              subtitle={`${e.id} · ${e.region_name} / ${e.branch_code} ${e.branch_name} · ${[e.city, e.district].filter(Boolean).join(' ') || e.location || '地點未填'} · ${e.type} · ${fmtDate(e.event_date)} · 投入 ${fmtMoney(e.budget)} · 模板 ${e.template_name ?? ''}`}
              action={<PhaseBadge phase={e.phase} />}>
              {e.description && <p className="mb-3 line-clamp-2 whitespace-pre-line text-[15px] leading-relaxed text-ink-soft" title={e.description}>{e.description}</p>}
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
                <Link href={`/admin/events/${e.id}`} className="btn-outline btn-sm"><Eye className="h-4 w-4" />瀏覽</Link>
                <Link href={`/admin/events/${e.id}/edit`} className="btn-outline btn-sm"><Pencil className="h-4 w-4" />修改</Link>
                <Link href={`/admin/events/${e.id}/report`} className="btn-primary btn-sm"><BarChart3 className="h-4 w-4" />報表</Link>
                <button type="button" onClick={() => setDel(e)} className="btn-outline btn-sm border-red-300 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" />刪除</button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {del && <DeleteEventDialog id={del.id} name={del.name} responses={STAGES.reduce((a, s) => a + del.counts[s], 0)} onClose={() => setDel(null)} />}
    </div>
  );
}
