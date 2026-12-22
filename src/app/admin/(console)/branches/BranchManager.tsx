'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, History, KeyRound, Power, Search, UserRoundCog, X } from 'lucide-react';
import { api } from '@/lib/client';
import type { BranchAccount } from '@/services/branches';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';

type HistRow = { contact_name: string; contact_phone_masked: string; started_at: string; ended_at: string | null };
const PAGE = 40;

export function BranchManager({ branches, initialQ }: { branches: BranchAccount[]; initialQ: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initialQ);
  const [login, setLogin] = useState<'' | 'on' | 'off'>('');
  const [showInactive, setShowInactive] = useState(false);
  const [page, setPage] = useState(0);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [hand, setHand] = useState<{ id: string; name: string; phone: string } | null>(null);
  const [hist, setHist] = useState<{ id: string; rows: HistRow[] } | null>(null);

  const done = (text: string) => { setMsg({ tone: 'ok', text }); router.refresh(); };
  const err = (text: string) => setMsg({ tone: 'err', text });

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return branches.filter((b) => (showInactive || b.active) && (!login || (login === 'on') === b.login_enabled) &&
      (!kw || [b.code, b.name, b.region_name ?? '', b.contact_name].some((x) => x.toLowerCase().includes(kw))));
  }, [branches, q, login, showInactive]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const view = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const enabled = branches.filter((b) => b.active && b.login_enabled).length;

  async function issuePin(b: BranchAccount) {
    const verb = b.login_enabled ? '重設' : '核發';
    if (!confirm(`${verb} ${b.code} ${b.name} 的登入驗證碼？${b.login_enabled ? '舊驗證碼將立即失效。' : ''}`)) return;
    const r = await api<{ pin: string }>(`/api/v1/admin/branches/${b.id}`, 'PATCH', { action: 'reset_pin' });
    if (r.ok) done(`${b.code} ${b.name} 的登入驗證碼：${r.data.pin}（僅顯示這一次，請以安全管道交給分會會長）`); else err(r.error.message);
  }

  return (
    <div className="space-y-5">
      {msg && <div className={cn('flex items-center justify-between rounded-xl px-4 py-3 font-bold', msg.tone === 'ok' ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>
        <span>{msg.text}</span><button onClick={() => setMsg(null)} aria-label="關閉"><X className="h-5 w-5" /></button></div>}

      <div className="card flex flex-wrap items-center gap-2 p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-mute" />
          <input className="input min-h-[44px] pl-10" placeholder="搜尋分會代碼、名稱、督導區、聯絡人" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        </div>
        <select className="input min-h-[44px] w-auto" value={login} onChange={(e) => { setLogin(e.target.value as '' | 'on' | 'off'); setPage(0); }} aria-label="登入狀態">
          <option value="">全部登入狀態</option><option value="on">已開通登入</option><option value="off">尚未開通</option>
        </select>
        <label className="flex items-center gap-1.5 text-[15px] font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={showInactive} onChange={(e) => { setShowInactive(e.target.checked); setPage(0); }} />含停用</label>
        <span className="text-[15px] text-ink-mute">已開通 {fmtNum(enabled)} 個分會</span>
      </div>

      <div className="rtable-wrap card overflow-x-auto">
        <table className="table-base rtable min-w-[900px]">
          <thead><tr><th>分會代碼</th><th>分會名稱</th><th>督導區</th><th>現任聯絡人</th><th>手機（遮罩）</th><th>登入</th><th className="text-right">活動</th><th>操作</th></tr></thead>
          <tbody>
            {view.map((b) => (
              <tr key={b.id} className={cn(!b.active && 'opacity-60')}>
                <td className="font-mono font-bold text-forest">{b.code}</td><td className="font-bold">{b.name}</td><td>{b.region_name}</td>
                <td>{b.contact_name || <span className="text-ink-mute">—</span>}</td><td className="font-mono">{b.contact_phone_masked || '—'}</td>
                <td><span className={cn('badge', b.login_enabled ? 'bg-sprout-50 text-sprout-700' : 'bg-gray-100 text-ink-mute')}>{b.login_enabled ? '已開通' : '未開通'}</span></td>
                <td className="text-right">{b.events}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    <button className="btn-ghost btn-sm" onClick={() => issuePin(b)} disabled={!b.active}><KeyRound className="h-4 w-4" />{b.login_enabled ? '重設碼' : '核發碼'}</button>
                    <button className="btn-ghost btn-sm" onClick={() => setHand({ id: b.id, name: '', phone: '' })}><UserRoundCog className="h-4 w-4" />{b.contact_name ? '交接' : '設定聯絡人'}</button>
                    <button className="btn-ghost btn-sm" onClick={async () => { const r = await api<HistRow[]>(`/api/v1/admin/branches/${b.id}`); if (r.ok) setHist({ id: b.id, rows: r.data }); }}><History className="h-4 w-4" />歷任</button>
                    <button className="btn-ghost btn-sm" onClick={async () => { const r = await api(`/api/v1/admin/branches/${b.id}`, 'PATCH', { action: 'toggle', active: !b.active }); if (r.ok) done(`${b.code} 已${b.active ? '停用' : '啟用'}`); }}><Power className="h-4 w-4" />{b.active ? '停用' : '啟用'}</button>
                  </div>
                  {hand?.id === b.id && (
                    <form className="mt-2 flex flex-wrap gap-2 rounded-xl bg-canvas p-3" onSubmit={async (e) => {
                      e.preventDefault();
                      const r = await api(`/api/v1/admin/branches/${b.id}`, 'PATCH', { action: 'handover', contact_name: hand.name, contact_phone: hand.phone });
                      if (r.ok) { setHand(null); done(b.contact_name ? `${b.code} 已完成聯絡人交接，歷史活動歸屬不變` : `${b.code} 已設定現任聯絡人`); } else err(r.error.fields ? Object.values(r.error.fields).join('；') : r.error.message);
                    }}>
                      <input className="input min-h-[40px] w-32" placeholder={b.contact_name ? '新任聯絡人' : '聯絡人姓名'} value={hand.name} onChange={(e) => setHand({ ...hand, name: e.target.value })} />
                      <input className="input min-h-[40px] w-40" placeholder="手機 09xxxxxxxx" type="tel" value={hand.phone} onChange={(e) => setHand({ ...hand, phone: e.target.value })} />
                      <button className="btn-primary btn-sm">{b.contact_name ? '確認交接' : '儲存聯絡人'}</button><button type="button" className="btn-ghost btn-sm" onClick={() => setHand(null)}>取消</button>
                    </form>
                  )}
                  {hist?.id === b.id && (
                    <div className="mt-2 rounded-xl bg-canvas p-3 text-[14px]">
                      {hist.rows.length === 0 && <div className="text-ink-mute">尚無聯絡人紀錄</div>}
                      {hist.rows.map((h, i) => <div key={i}>{h.contact_name} {h.contact_phone_masked} · {fmtDateTime(h.started_at)} ～ {h.ended_at ? fmtDateTime(h.ended_at) : '現任'}</div>)}
                      <button className="mt-1 font-bold text-forest" onClick={() => setHist(null)}>收合</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {view.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-ink-mute">沒有符合條件的分會</td></tr>}
          </tbody>
        </table>
        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[15px]">
          <span className="text-ink-mute">共 {fmtNum(filtered.length)} 個分會</span>
          <div className="flex items-center gap-2">
            <button className="btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="上一頁"><ChevronLeft className="h-4 w-4" /></button>
            <span className="tabular-nums">{page + 1} / {pages}</span>
            <button className="btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="下一頁"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
