'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '@/lib/client';
import type { RegSummary } from '@/services/group-reg';
import { cn, compareRegionName, fmtDateTime, fmtNum } from '@/lib/util';

const AREA_ORDER = ['北區', '桃竹苗區', '中區', '南區'];

/** 後台：各區協會／督導區的團報狀況（檢視、修改、刪除、新增） */
export function RegistrationTable({ eventId, regs, regions }: { eventId: string; regs: RegSummary[]; regions: { id: string; code: string; name: string; area: string }[] }) {
  const router = useRouter();
  const [area, setArea] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | 'done' | 'none'>('');
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState('');
  const regByRegion = useMemo(() => new Map(regs.map((r) => [r.region_id, r])), [regs]);
  const areas = useMemo(() => [...new Set(regions.map((r) => r.area).filter(Boolean))]
    .sort((a, b) => (AREA_ORDER.indexOf(a) + 1 || 99) - (AREA_ORDER.indexOf(b) + 1 || 99)), [regions]);
  // 每個督導區一列：已團報的帶出團報資料，未團報的顯示「尚未團報」
  const rows = useMemo(() => regions
    .filter((r) => (!area || r.area === area) && (!q.trim() || `${r.code}${r.name}${regByRegion.get(r.id)?.leader_name ?? ''}`.toUpperCase().includes(q.trim().toUpperCase())))
    .filter((r) => (status === 'done' ? regByRegion.has(r.id) : status === 'none' ? !regByRegion.has(r.id) : true))
    .sort((a, b) => Number(regByRegion.has(b.id)) - Number(regByRegion.has(a.id)) || compareRegionName(a.name, b.name) || a.code.localeCompare(b.code)), [regions, area, q, status, regByRegion]);
  const total = regs.reduce((a, r) => a + Number(r.members), 0);
  const notYet = regions.filter((r) => !regByRegion.has(r.id)).sort((a, b) => compareRegionName(a.name, b.name));

  async function remove(r: RegSummary) {
    if (!confirm(`確定要刪除 ${r.region_code} ${r.region_name} 的團報（${r.members} 位）？刪除後無法復原。`)) return;
    const res = await api(`/api/v1/admin/group-regs/${r.id}`, 'DELETE');
    if (res.ok) { setMsg(`已刪除 ${r.region_code} ${r.region_name} 的團報`); router.refresh(); } else setMsg(res.error.message);
  }

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-xl bg-sprout-50 px-4 py-3 font-bold text-[#2F5203]">{msg}</div>}
      <div className="grid gap-3 sm:grid-cols-4">
        {([['已團報督導區', `${fmtNum(regs.length)} / ${fmtNum(regions.length)}`], ['團報人數', fmtNum(total)],
          ['需要接駁', fmtNum(regs.reduce((a, r) => a + Number(r.shuttle), 0))], ['尚未團報', fmtNum(regions.length - regs.length)]] as const).map(([l, v]) => (
          <div key={l} className="card p-4"><div className="text-[14px] text-ink-mute">{l}</div><div className="text-[24px] font-black tabular-nums text-forest">{v}</div></div>
        ))}
      </div>
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div><label className="label" htmlFor="r-area">區協會名稱</label>
          <select id="r-area" className="input min-h-[44px]" value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">全部區協會</option>{areas.map((a) => <option key={a}>{a}</option>)}</select></div>
        <div className="min-w-[220px] flex-1"><label className="label" htmlFor="r-q">督導區代號／名稱／督導長</label>
          <input id="r-q" className="input min-h-[44px]" placeholder="例如 SZ001、基隆" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div><label className="label" htmlFor="r-st">團報狀態</label>
          <select id="r-st" className="input min-h-[44px]" value={status} onChange={(e) => setStatus(e.target.value as '' | 'done' | 'none')}>
            <option value="">全部</option><option value="done">已團報</option><option value="none">尚未團報</option></select></div>
        <button type="button" className="btn-ghost btn-sm min-h-[44px]" disabled={!area && !q && !status} onClick={() => { setArea(''); setQ(''); setStatus(''); }}><RotateCcw className="h-4 w-4" />清除條件</button>
        <div className="ml-auto flex items-end gap-2">
          <div><label className="label" htmlFor="r-add">新增團報</label>
            <select id="r-add" className="input min-h-[44px]" value={add} onChange={(e) => setAdd(e.target.value)}>
              <option value="">選擇尚未團報的督導區</option>{notYet.map((r) => <option key={r.id} value={r.id}>{`${r.code} ${r.name}`}</option>)}</select></div>
          <Link aria-disabled={!add} href={add ? `/admin/region-events/${eventId}/reg/${add}` : '#'} className={cn('btn-primary btn-sm min-h-[44px]', !add && 'pointer-events-none opacity-50')}><Plus className="h-4 w-4" />新增</Link>
        </div>
      </div>
      <div className="rtable-wrap card overflow-x-auto">
        <table className="table-base rtable min-w-[1100px]">
          <thead><tr><th>區協會名稱</th><th>督導區代號</th><th>督導區名稱</th><th>團報狀態</th><th>督導長</th><th>聯絡電話</th><th className="text-right">人數</th><th className="text-right">需接駁</th><th>最後更新</th><th>操作</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const g = regByRegion.get(r.id);
              return (
                <tr key={r.id} className={cn(!g && 'text-ink-mute')}>
                  <td className="whitespace-nowrap">{r.area || '—'}</td>
                  <td className="font-mono font-bold text-forest">{r.code}</td>
                  <td className="whitespace-nowrap font-bold">{r.name}</td>
                  <td className="whitespace-nowrap">{g ? <span className="badge bg-sprout-50 text-sprout-700">已團報</span> : <span className="badge bg-gray-100 text-ink-mute">尚未團報</span>}</td>
                  <td className="whitespace-nowrap">{g?.leader_name || '—'}</td>
                  <td className="whitespace-nowrap text-[14px]">{g?.leader_phone || '—'}</td>
                  <td className="text-right tabular-nums font-bold">{g ? fmtNum(g.members) : '—'}</td>
                  <td className="text-right tabular-nums">{g ? fmtNum(g.shuttle) : '—'}</td>
                  <td className="whitespace-nowrap text-[14px] tabular-nums">{g ? <>{fmtDateTime(g.updated_at)}<span className="block text-[12px] text-ink-mute">{g.updated_by === 'admin' ? '後台' : '督導區'}</span></> : '—'}</td>
                  <td><div className="flex flex-nowrap gap-1">
                    {g ? <>
                      <Link href={`/admin/region-events/${eventId}/reg/${r.id}?view=1`} className="btn-ghost btn-sm whitespace-nowrap"><Eye className="h-4 w-4" />檢視</Link>
                      <Link href={`/admin/region-events/${eventId}/reg/${r.id}`} className="btn-ghost btn-sm whitespace-nowrap"><Pencil className="h-4 w-4" />修改</Link>
                      <button type="button" className="btn-ghost btn-sm whitespace-nowrap text-red-700" onClick={() => remove(g)}><Trash2 className="h-4 w-4" />刪除</button>
                    </> : <Link href={`/admin/region-events/${eventId}/reg/${r.id}`} className="btn-ghost btn-sm whitespace-nowrap"><Plus className="h-4 w-4" />新增</Link>}
                  </div></td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={10} className="py-10 text-center text-ink-mute">沒有符合條件的督導區</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
