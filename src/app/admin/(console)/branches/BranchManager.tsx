'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, RotateCcw, KeyRound, Power, X, Send, History } from 'lucide-react';
import { api } from '@/lib/client';
import type { BranchAccount } from '@/services/branches';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';
import { ImportPanel } from './ImportPanel';

const PAGE_SIZES = [20, 50, 100] as const;
const AREA_ORDER = ['北區', '桃竹苗區', '中區', '南區'];
const ZH_NUM: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
/** 督導區排序鍵：「第一區」→「第001區」，讓第十區排在第九區之後 */
const regionKey = (n: string) => n.replace(/第([一二三四五六七八九十]+)區/g, (_, t: string) => {
  const v = t.length === 1 ? (ZH_NUM[t] ?? 0) : t[0] === '十' ? 10 + (ZH_NUM[t[1]] ?? 0) : (ZH_NUM[t[0]] ?? 0) * 10 + (ZH_NUM[t[2]] ?? 0);
  return `第${String(v).padStart(3, '0')}區`;
});

export function BranchManager({ branches, initialQ }: { branches: BranchAccount[]; initialQ: string }) {
  const router = useRouter();
  // 搜尋條件：區域、督導區、分會代碼、分會名稱、開通狀態、含停用
  const q0 = initialQ.trim();
  const isCode = /^[A-Za-z]\d{0,3}$/.test(q0);
  const [f, setF] = useState({ area: '', region: '', code: isCode ? q0 : '', name: isCode ? '' : q0 });
  const [login, setLogin] = useState<'' | 'on' | 'off' | 'stopped'>('');
  const [showInactive, setShowInactive] = useState(false);
  const [size, setSize] = useState<(typeof PAGE_SIZES)[number]>(20);
  const [page, setPage] = useState(0);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  // 剛按過停用／啟用的分會先留在畫面上，讓操作者看到狀態變成「已停用」（重新整理頁面後依篩選條件顯示）
  const [touched, setTouched] = useState<Set<string>>(new Set());
  // 批次發送核發碼：勾選的分會（跨頁保留）
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [includeEnabled, setIncludeEnabled] = useState(false);
  const [sending, setSending] = useState<{ done: number; total: number } | null>(null);

  const done = (text: string) => { setMsg({ tone: 'ok', text }); router.refresh(); };
  const err = (text: string) => setMsg({ tone: 'err', text });

  const areas = useMemo(() => [...new Set(branches.map((b) => b.area).filter(Boolean))]
    .sort((a, b) => (AREA_ORDER.indexOf(a) + 1 || 99) - (AREA_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b, 'zh-Hant-TW')), [branches]);
  // 督導區選單跟著區域連動
  const regions = useMemo(() => [...new Set(branches.filter((b) => !f.area || b.area === f.area).map((b) => b.region_name ?? '').filter(Boolean))]
    .sort((a, b) => regionKey(a).localeCompare(regionKey(b), 'zh-Hant-TW')), [branches, f.area]);
  const setField = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v = e.target.value;
    setF(k === 'area' ? { ...f, area: v, region: '' } : { ...f, [k]: v }); setPage(0);
  };

  const filtered = useMemo(() => {
    const code = f.code.trim().toUpperCase().replace(/^ACH0/, ''), name = f.name.trim();
    // 開通狀態：已開通＝啟用中且已核發驗證碼；未開通＝啟用中但未核發；已停用＝停用（選「已停用」時不需勾含停用）
    const status = (b: BranchAccount) => (!b.active ? 'stopped' : b.login_enabled ? 'on' : 'off');
    return branches.filter((b) => (login ? status(b) === login : (showInactive || b.active || touched.has(b.id))) &&
      (!f.area || b.area === f.area) &&
      (!f.region || b.region_name === f.region) &&
      (!code || b.code.toUpperCase().includes(code)) &&
      (!name || b.name.includes(name)));
  }, [branches, f, login, showInactive, touched]);
  const anyFilter = Object.values(f).some(Boolean) || !!login || showInactive;
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const cur = Math.min(page, pages - 1);
  const view = filtered.slice(cur * size, cur * size + size);
  const enabled = branches.filter((b) => b.active && b.login_enabled).length;
  const byId = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);
  const pickedList = [...picked].map((id) => byId.get(id)).filter((b): b is BranchAccount => !!b && b.active);
  const pickedEnabled = pickedList.filter((b) => b.login_enabled).length;
  const willSend = includeEnabled ? pickedList.length : pickedList.length - pickedEnabled;
  const selectable = (b: BranchAccount) => b.active;
  const viewSel = view.filter(selectable);
  const allViewPicked = viewSel.length > 0 && viewSel.every((b) => picked.has(b.id));
  const filteredSel = filtered.filter(selectable);
  const togglePick = (id: string) => { const n = new Set(picked); if (n.has(id)) n.delete(id); else n.add(id); setPicked(n); };
  const toggleView = () => { const n = new Set(picked); viewSel.forEach((b) => (allViewPicked ? n.delete(b.id) : n.add(b.id))); setPicked(n); };

  async function batchSend() {
    if (willSend === 0) { err(pickedEnabled ? '勾選的分會都已開通；如要重設驗證碼，請勾選「已開通的分會也重設」' : '請先勾選要發送的分會'); return; }
    const warn = includeEnabled && pickedEnabled ? `\n其中 ${pickedEnabled} 個已開通的分會會重設驗證碼，舊驗證碼將立即失效。` : (pickedEnabled ? `\n已開通的 ${pickedEnabled} 個分會會略過。` : '');
    if (!confirm(`批次發送核發碼給 ${willSend} 個分會？每個分會會產生新的驗證碼並寄出通知信。${warn}`)) return;
    const c = await api<{ batchId: string; total: number; skipped: string[] }>('/api/v1/admin/pin-batches', 'POST', { branchIds: pickedList.map((b) => b.id), resetEnabled: includeEnabled });
    if (!c.ok) { err(c.error.message); return; }
    setSending({ done: 0, total: c.data.total });
    let last = { sent: 0, failed: 0, pending: c.data.total };
    for (let guard = 0; last.pending > 0 && guard < 200; guard++) {
      const r = await api<{ sent: number; failed: number; pending: number }>(`/api/v1/admin/pin-batches/${c.data.batchId}`, 'POST', {});
      if (!r.ok) { setSending(null); err(`發送中斷：${r.error.message}（已完成的部分保留，可到「批次發送歷程」查看）`); router.refresh(); return; }
      last = r.data; setSending({ done: last.sent + last.failed, total: c.data.total });
    }
    setSending(null); setPicked(new Set()); setIncludeEnabled(false);
    done(`批次發送完成：成功 ${last.sent} 筆${last.failed ? `、失敗 ${last.failed} 筆` : ''}${c.data.skipped.length ? `、略過 ${c.data.skipped.length} 筆` : ''}。驗證碼只寫在通知信中，可到「批次發送歷程」查看明細。`);
  }

  async function issuePin(b: BranchAccount) {
    const verb = b.login_enabled ? '重設' : '核發';
    if (!confirm(`${verb} ${b.code} ${b.name} 的登入驗證碼？${b.login_enabled ? '舊驗證碼將立即失效。' : ''}`)) return;
    const r = await api<{ pin: string; mail?: { sent: boolean; to: string; test: boolean; error?: string } }>(`/api/v1/admin/branches/${b.id}`, 'PATCH', { action: 'reset_pin' });
    if (!r.ok) { err(r.error.message); return; }
    const m = r.data.mail;
    const mailNote = !m ? '' : m.sent ? `｜已寄出通知信至 ${m.to}${m.test ? '（測試）' : ''}` : `｜通知信未寄出：${m.error ?? '未知原因'}`;
    done(`${b.code} ${b.name} 的登入驗證碼：${r.data.pin}（僅顯示這一次，請以安全管道交給分會）${mailNote}`);
  }

  return (
    <div className="space-y-5">
      {msg && <div className={cn('flex items-center justify-between rounded-xl px-4 py-3 font-bold', msg.tone === 'ok' ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>
        <span>{msg.text}</span><button onClick={() => setMsg(null)} aria-label="關閉"><X className="h-5 w-5" /></button></div>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[15px] text-ink-mute">已開通 {fmtNum(enabled)} 個分會・啟用中 {fmtNum(branches.filter((b) => b.active).length)} 個</span>
        <div className="flex flex-wrap items-center gap-2">
          <ImportPanel />
        </div>
      </div>

      {/* 搜尋條件：全部放在同一列（螢幕較窄時自動換行） */}
      <div className="card p-4">
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,1.2fr)_minmax(0,0.9fr)_auto_auto]">
          <div>
            <label className="label" htmlFor="b-area">區域</label>
            <select id="b-area" className="input min-h-[44px]" value={f.area} onChange={setField('area')}>
              <option value="">全部區域</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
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
          <div>
            <label className="label" htmlFor="b-login">開通狀態</label>
            <select id="b-login" className="input min-h-[44px]" value={login} onChange={(e) => { setLogin(e.target.value as '' | 'on' | 'off' | 'stopped'); setPage(0); }}>
              <option value="">全部</option><option value="on">已開通</option><option value="off">未開通</option><option value="stopped">已停用</option>
            </select>
          </div>
          <label className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap text-[15px] font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={showInactive} onChange={(e) => { setShowInactive(e.target.checked); setPage(0); }} />含停用</label>
          <button type="button" className="btn-ghost btn-sm min-h-[44px] whitespace-nowrap" disabled={!anyFilter}
            onClick={() => { setF({ area: '', region: '', code: '', name: '' }); setLogin(''); setShowInactive(false); setPage(0); }}>
            <RotateCcw className="h-4 w-4" />清除條件</button>
        </div>
      </div>

      {/* 批次發送核發碼：勾選後出現操作列 */}
      <div className={cn('card flex flex-wrap items-center gap-3 p-4', picked.size === 0 && 'bg-paper')}>
        <span className="text-[15px] font-bold">已勾選 {fmtNum(pickedList.length)} 個分會{pickedEnabled > 0 && <span className="font-normal text-ink-mute">（其中已開通 {pickedEnabled} 個）</span>}</span>
        {filteredSel.length > 0 && <button type="button" className="btn-ghost btn-sm" onClick={() => { const n = new Set(picked); filteredSel.forEach((b) => n.add(b.id)); setPicked(n); }}>勾選全部符合條件（{fmtNum(filteredSel.length)}）</button>}
        {picked.size > 0 && <button type="button" className="btn-ghost btn-sm" onClick={() => setPicked(new Set())}>取消勾選</button>}
        <label className="flex items-center gap-1.5 text-[15px]"><input type="checkbox" className="h-5 w-5 accent-forest" checked={includeEnabled} onChange={(e) => setIncludeEnabled(e.target.checked)} />已開通的分會也重設（舊驗證碼會失效）</label>
        <button type="button" className="btn-primary btn-sm ml-auto min-h-[44px]" disabled={!!sending || willSend === 0} onClick={batchSend}>
          <Send className="h-4 w-4" />{sending ? `發送中 ${sending.done}/${sending.total}…` : `批次發送核發碼${willSend ? `（${willSend}）` : ''}`}</button>
        <Link href="/admin/branches/pin-batches" className="btn-ghost btn-sm min-h-[44px]"><History className="h-4 w-4" />批次發送歷程</Link>
        {pickedList.length > 0 && willSend === 0 && !sending && (
          <p className="w-full text-right text-[14px] font-bold text-gold-700">勾選的都是已開通分會，請勾選「已開通的分會也重設」才能發送</p>)}
      </div>

      <div className="rtable-wrap card overflow-x-auto">
        <table className="table-base rtable min-w-[1600px]">
          <thead><tr>
            <th className="w-10"><input type="checkbox" className="h-5 w-5 accent-forest" aria-label="勾選本頁" checked={allViewPicked} disabled={viewSel.length === 0} onChange={toggleView} /></th>
            <th>區域</th><th>隸屬督委會名稱</th><th>隸屬團體名稱</th><th>分會編號</th><th>分會名稱</th><th>分會信箱</th>
            <th>開通狀態</th><th className="text-right">活動</th><th>操作</th><th>更新日期</th><th>核發日期</th><th>停用日期</th>
          </tr></thead>
          <tbody>
            {view.map((b) => (
              <tr key={b.id} className={cn(!b.active && 'opacity-60', picked.has(b.id) && 'bg-sprout-50/60')}>
                <td><input type="checkbox" className="h-5 w-5 accent-forest" aria-label={`勾選 ${b.code}`} checked={picked.has(b.id)} disabled={!selectable(b)} onChange={() => togglePick(b.id)} /></td>
                <td className="whitespace-nowrap">{b.area || '—'}</td>
                <td className="whitespace-nowrap">{b.region_name}</td>
                <td className="whitespace-nowrap">{b.temple || '—'}</td>
                <td className="font-mono font-bold text-forest">{b.code}</td>
                <td className="whitespace-nowrap font-bold">{b.name}</td>
                <td className="whitespace-nowrap text-[14px]">{b.email ? <a className="text-forest hover:underline" href={`mailto:${b.email}`}>{b.email}</a> : '—'}</td>
                <td className="whitespace-nowrap">{!b.active
                  ? <span className="badge whitespace-nowrap bg-red-50 text-red-700">已停用</span>
                  : <span className={cn('badge whitespace-nowrap', b.login_enabled ? 'bg-sprout-50 text-sprout-700' : 'bg-gray-100 text-ink-mute')}>{b.login_enabled ? '已開通' : '未開通'}</span>}</td>
                <td className="text-right">{b.events}</td>
                <td>
                  <div className="flex flex-nowrap gap-1 whitespace-nowrap">
                    <button className="btn-ghost btn-sm" onClick={() => issuePin(b)} disabled={!b.active}><KeyRound className="h-4 w-4" />{b.login_enabled ? '重設碼' : '核發碼'}</button>
                    <button className="btn-ghost btn-sm" onClick={async () => { if (b.active && !confirm(`確定要停用 ${b.code} ${b.name}？停用後分會將無法登入（資料與活動保留）。`)) return; const r = await api(`/api/v1/admin/branches/${b.id}`, 'PATCH', { action: 'toggle', active: !b.active }); if (r.ok) { setTouched(new Set(touched).add(b.id)); done(`${b.code} ${b.name} 已${b.active ? '停用' : '啟用'}`); } else err(r.error.message); }}><Power className="h-4 w-4" />{b.active ? '停用' : '啟用'}</button>
                  </div>
                </td>
                <td className="whitespace-nowrap text-[14px] tabular-nums text-ink-soft">{b.updated_at ? fmtDateTime(b.updated_at) : '—'}</td>
                <td className="whitespace-nowrap text-[14px] tabular-nums text-ink-soft">{b.login_enabled && b.pin_issued_at ? fmtDateTime(b.pin_issued_at) : '—'}</td>
                <td className="whitespace-nowrap text-[14px] tabular-nums">{b.deactivated_at
                  ? <span className="text-red-700">{fmtDateTime(b.deactivated_at)}<span className="block text-[12px] text-ink-mute">{b.deactivated_reason === 'manual' ? '手動停用' : '總表未列'}</span></span>
                  : <span className="text-ink-mute">—</span>}</td>
              </tr>
            ))}
            {view.length === 0 && <tr><td colSpan={13} className="py-10 text-center text-ink-mute">沒有符合條件的分會</td></tr>}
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
