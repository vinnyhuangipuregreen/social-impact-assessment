'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, RotateCcw, KeyRound, Power, X } from 'lucide-react';
import { api } from '@/lib/client';
import type { BranchAccount } from '@/services/branches';
import { cn, fmtNum } from '@/lib/util';

const PAGE_SIZES = [20, 50, 100] as const;
const ZH_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
/** 督導區排序鍵：「第一區」→「第001區」，讓第十區排在第九區之後 */
const regionKey = (n: string) => n.replace(/第([一二三四五六七八九十]+)區/g, (_, t: string) => {
  const v = t.length === 1 ? (ZH_NUM[t] ?? 0) : t[0] === '十' ? 10 + (ZH_NUM[t[1]] ?? 0) : (ZH_NUM[t[0]] ?? 0) * 10 + (ZH_NUM[t[2]] ?? 0);
  return `第${String(v).padStart(3, '0')}區`;
});

export function BranchManager({ branches, initialQ }: { branches: BranchAccount[]; initialQ: string }) {
  const router = useRouter();
  // 搜尋條件：督導區、分會代碼、分會名稱、登入狀態、含停用
  const q0 = initialQ.trim();
  const isCode = /^[A-Za-z]\d{0,3}$/.test(q0);
  const [f, setF] = useState({ region: '', code: isCode ? q0 : '', name: isCode ? '' : q0 });
  const [login, setLogin] = useState<'' | 'on' | 'off'>('');
  const [showInactive, setShowInactive] = useState(false);
  const [size, setSize] = useState<(typeof PAGE_SIZES)[number]>(20);
  const [page, setPage] = useState(0);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const done = (text: string) => { setMsg({ tone: 'ok', text }); router.refresh(); };
  const err = (text: string) => setMsg({ tone: 'err', text });

  const regions = useMemo(() => [...new Set(branches.map((b) => b.region_name ?? '').filter(Boolean))]
    .sort((a, b) => regionKey(a).localeCompare(regionKey(b), 'zh-Hant-TW')), [branches]);
  const setField = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setF({ ...f, [k]: e.target.value }); setPage(0); };

  const filtered = useMemo(() => {
    const code = f.code.trim().toUpperCase().replace(/^ACH0/, ''), name = f.name.trim();
    return branches.filter((b) => (showInactive || b.active) && (!login || (login === 'on') === b.login_enabled) &&
      (!f.region || b.region_name === f.region) &&
      (!code || b.code.toUpperCase().includes(code)) &&
      (!name || b.name.includes(name)));
  }, [branches, f, login, showInactive]);
  const anyFilter = Object.values(f).some(Boolean) || !!login || showInactive;
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const cur = Math.min(page, pages - 1);
  const view = filtered.slice(cur * size, cur * size + size);
  const enabled = branches.filter((b) => b.active && b.login_enabled).length;

  async function issuePin(b: BranchAccount) {
    const verb = b.login_enabled ? '重設' : '核發';
    if (!confirm(`${verb} ${b.code} ${b.name} 的登入驗證碼？${b.login_enabled ? '舊驗證碼將立即失效。' : ''}`)) return;
    const r = await api<{ pin: string }>(`/api/v1/admin/branches/${b.id}`, 'PATCH', { action: 'reset_pin' });
    if (r.ok) done(`${b.code} ${b.name} 的登入驗證碼：${r.data.pin}（僅顯示這一次，請以安全管道交給分會）`); else err(r.error.message);
  }

  return (
    <div className="space-y-5">
      {msg && <div className={cn('flex items-center justify-between rounded-xl px-4 py-3 font-bold', msg.tone === 'ok' ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>
        <span>{msg.text}</span><button onClick={() => setMsg(null)} aria-label="關閉"><X className="h-5 w-5" /></button></div>}

      <div className="card space-y-3 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="b-region">督導區</label>
            <select id="b-region" className="input min-h-[44px]" value={f.region} onChange={setField('region')}>
              <option value="">全部督導區</option>
              {regions.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="b-code">分會代碼</label>
            <input id="b-code" className="input min-h-[44px] font-mono uppercase" placeholder="例如 A101" value={f.code} onChange={setField('code')} />
          </div>
          <div>
            <label className="label" htmlFor="b-name">分會名稱</label>
            <input id="b-name" className="input min-h-[44px]" placeholder="輸入部分名稱，如 士林" value={f.name} onChange={setField('name')} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input min-h-[44px] w-auto" value={login} onChange={(e) => { setLogin(e.target.value as '' | 'on' | 'off'); setPage(0); }} aria-label="登入狀態">
            <option value="">全部登入狀態</option><option value="on">已開通</option><option value="off">未開通</option>
          </select>
          <label className="flex items-center gap-1.5 text-[15px] font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={showInactive} onChange={(e) => { setShowInactive(e.target.checked); setPage(0); }} />含停用</label>
          <span className="text-[15px] text-ink-mute">已開通 {fmtNum(enabled)} 個分會</span>
          <button type="button" className="btn-ghost btn-sm ml-auto" disabled={!anyFilter}
            onClick={() => { setF({ region: '', code: '', name: '' }); setLogin(''); setShowInactive(false); setPage(0); }}>
            <RotateCcw className="h-4 w-4" />清除條件</button>
        </div>
      </div>

      <div className="rtable-wrap card overflow-x-auto">
        <table className="table-base rtable min-w-[1320px]">
          <thead><tr>
            <th>區域</th><th>督導區代號</th><th>隸屬督委會名稱</th><th>隸屬團體名稱</th><th>分會編號</th><th>分會名稱</th><th>分會信箱</th>
            <th>登入狀態</th><th className="text-right">活動</th><th>操作</th>
          </tr></thead>
          <tbody>
            {view.map((b) => (
              <tr key={b.id} className={cn(!b.active && 'opacity-60')}>
                <td className="whitespace-nowrap">{b.area || '—'}</td>
                <td className="font-mono text-[14px] text-ink-soft">{/^SZ/.test(b.region_code) ? b.region_code : '—'}</td>
                <td className="whitespace-nowrap">{b.region_name}</td>
                <td className="whitespace-nowrap">{b.temple || '—'}</td>
                <td className="font-mono font-bold text-forest">{b.code}</td>
                <td className="whitespace-nowrap font-bold">{b.name}{!b.active && <span className="ml-1.5 badge bg-gray-100 text-ink-mute">已停用</span>}</td>
                <td className="whitespace-nowrap text-[14px]">{b.email ? <a className="text-forest hover:underline" href={`mailto:${b.email}`}>{b.email}</a> : '—'}</td>
                <td className="whitespace-nowrap"><span className={cn('badge whitespace-nowrap', b.login_enabled ? 'bg-sprout-50 text-sprout-700' : 'bg-gray-100 text-ink-mute')}>{b.login_enabled ? '已開通' : '未開通'}</span></td>
                <td className="text-right">{b.events}</td>
                <td>
                  <div className="flex flex-nowrap gap-1 whitespace-nowrap">
                    <button className="btn-ghost btn-sm" onClick={() => issuePin(b)} disabled={!b.active}><KeyRound className="h-4 w-4" />{b.login_enabled ? '重設碼' : '核發碼'}</button>
                    <button className="btn-ghost btn-sm" onClick={async () => { const r = await api(`/api/v1/admin/branches/${b.id}`, 'PATCH', { action: 'toggle', active: !b.active }); if (r.ok) done(`${b.code} 已${b.active ? '停用' : '啟用'}`); else err(r.error.message); }}><Power className="h-4 w-4" />{b.active ? '停用' : '啟用'}</button>
                  </div>
                </td>
              </tr>
            ))}
            {view.length === 0 && <tr><td colSpan={10} className="py-10 text-center text-ink-mute">沒有符合條件的分會</td></tr>}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[15px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-ink-mute">共 {fmtNum(filtered.length)} 個分會{filtered.length > 0 && `，第 ${fmtNum(cur * size + 1)}～${fmtNum(Math.min(filtered.length, cur * size + size))} 筆`}</span>
            <label className="flex items-center gap-1.5 text-ink-soft">
              <select className="input min-h-[40px] w-auto py-1" value={size} onChange={(e) => { setSize(Number(e.target.value) as (typeof PAGE_SIZES)[number]); setPage(0); }} aria-label="每頁筆數">
                {PAGE_SIZES.map((n) => <option key={n} value={n}>每 {n} 筆分頁</option>)}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-ghost btn-sm" disabled={cur === 0} onClick={() => setPage(cur - 1)} aria-label="上一頁"><ChevronLeft className="h-4 w-4" /></button>
            <span className="tabular-nums">{cur + 1} / {pages}</span>
            <button className="btn-ghost btn-sm" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} aria-label="下一頁"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
