'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/client';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';

type Title = { id: string; name: string; sort_order: number; used: number; updated_at: string };

/** 參數設定 →「佛光會職稱設定」頁籤：新增、修改、刪除、調整順序（立即套用到前台團報表單與 Excel 範例檔） */
export function TitleManager({ initial }: { initial: Title[] }) {
  const [titles, setTitles] = useState(initial);
  const [name, setName] = useState('');
  const [editId, setEditId] = useState('');
  const [editName, setEditName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState<{ id: string; text: string } | null>(null);

  async function call<T extends { titles: Title[] }>(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown, errId = '') {
    setBusy(true); setMsg(null); setErr(null);
    const r = await api<T>(url, method, body);
    setBusy(false);
    if (!r.ok) { setErr({ id: errId, text: r.error.fields?.name ? `${r.error.message}` : r.error.message }); return null; }
    setTitles(r.data.titles);
    return r.data;
  }

  async function add() {
    const v = name.trim();
    if (!v) { setErr({ id: 'new', text: '請輸入職稱名稱' }); return; }
    if (await call('/api/v1/admin/group-titles', 'POST', { name: v }, 'new')) { setName(''); setMsg({ ok: true, text: `已新增「${v}」` }); }
  }
  async function rename(t: Title) {
    const v = editName.trim();
    if (v === t.name) { setEditId(''); return; }
    const r = await call<{ titles: Title[]; updated: number }>(`/api/v1/admin/group-titles/${t.id}`, 'PATCH', { name: v }, t.id);
    if (r) { setEditId(''); setMsg({ ok: true, text: `已將「${t.name}」改為「${v}」${r.updated ? `，已送出的團報名單 ${fmtNum(r.updated)} 筆一併更新` : ''}` }); }
  }
  async function remove(t: Title) {
    const note = t.used ? `\n已送出的團報名單有 ${t.used} 位使用這個職稱，資料會保留原本的職稱，但之後不能再選擇。` : '';
    if (!confirm(`確定要刪除職稱「${t.name}」？${note}`)) return;
    if (await call(`/api/v1/admin/group-titles/${t.id}`, 'DELETE', undefined, t.id)) setMsg({ ok: true, text: `已刪除「${t.name}」` });
  }
  async function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= titles.length) return;
    const ids = titles.map((t) => t.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const prev = titles;
    setTitles(ids.map((id) => prev.find((t) => t.id === id)!)); // 先更新畫面
    if (!(await call('/api/v1/admin/group-titles', 'PUT', { ids }))) setTitles(prev);
  }

  return (
    <div className="card space-y-5 p-5 sm:p-6">
      <p className="text-[15px] text-ink-soft">這裡的職稱與順序，會套用到前台「督導區團報專區」團報名單的「佛光會職稱」下拉選單，以及團報名單範例檔（Excel）。</p>

      <form className="flex flex-wrap items-start gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <label className="sr-only" htmlFor="title-new">新增職稱</label>
          <input id="title-new" className={cn('input min-h-[44px]', err?.id === 'new' && 'border-red-400')} placeholder="例如 顧問" value={name} maxLength={20}
            onChange={(e) => { setName(e.target.value); setErr(null); }} />
          {err?.id === 'new' && <p className="err">{err.text}</p>}
        </div>
        <button type="submit" className="btn-primary min-h-[44px]" disabled={busy}><Plus className="h-4 w-4" />新增職稱</button>
      </form>

      {msg && <p className={cn('rounded-xl px-4 py-2.5 font-bold', msg.ok ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>{msg.text}</p>}
      {err && err.id === '' && <p className="rounded-xl bg-red-50 px-4 py-2.5 font-bold text-red-700">{err.text}</p>}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="table-base">
          <thead><tr><th className="w-12 sm:w-16">順序</th><th>佛光會職稱</th><th className="hidden w-28 text-right md:table-cell">已使用</th><th className="hidden w-44 lg:table-cell">更新日期</th><th className="w-px whitespace-nowrap sm:w-[300px]">操作</th></tr></thead>
          <tbody>
            {titles.map((t, i) => (
              <tr key={t.id}>
                <td data-label="順序" className="tabular-nums text-ink-mute">{i + 1}</td>
                <td data-label="佛光會職稱">
                  {editId === t.id ? (
                    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void rename(t); }}>
                      <input autoFocus aria-label={`修改「${t.name}」`} className={cn('input min-h-[40px] w-full min-w-[7rem] max-w-[220px] py-1', err?.id === t.id && 'border-red-400')} value={editName} maxLength={20}
                        onChange={(e) => { setEditName(e.target.value); setErr(null); }} onKeyDown={(e) => { if (e.key === 'Escape') setEditId(''); }} />
                      <button type="submit" className="btn-primary btn-sm whitespace-nowrap" disabled={busy}><Check className="h-4 w-4" />儲存</button>
                      <button type="button" className="btn-ghost btn-sm whitespace-nowrap" onClick={() => { setEditId(''); setErr(null); }}><X className="h-4 w-4" />取消</button>
                      {err?.id === t.id && <p className="err w-full">{err.text}</p>}
                    </form>
                  ) : <span className="font-bold">{t.name}</span>}
                </td>
                <td data-label="已使用" className="hidden text-right tabular-nums md:table-cell">{t.used ? `${fmtNum(t.used)} 位` : '—'}</td>
                <td data-label="更新日期" className="hidden whitespace-nowrap tabular-nums text-ink-mute lg:table-cell">{fmtDateTime(t.updated_at)}</td>
                <td data-label="操作">
                  <div className="flex flex-nowrap items-center gap-0 sm:gap-1">
                    <button type="button" className="rounded-lg p-1.5 sm:p-2 text-forest hover:bg-forest-50 disabled:opacity-30" aria-label={`將「${t.name}」上移`} title="上移" disabled={busy || i === 0} onClick={() => void move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" className="rounded-lg p-1.5 sm:p-2 text-forest hover:bg-forest-50 disabled:opacity-30" aria-label={`將「${t.name}」下移`} title="下移" disabled={busy || i === titles.length - 1} onClick={() => void move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" className="btn-ghost btn-sm whitespace-nowrap px-2 sm:px-3" disabled={busy} onClick={() => { setEditId(t.id); setEditName(t.name); setErr(null); setMsg(null); }}><Pencil className="h-4 w-4" /><span className="sr-only sm:not-sr-only sm:whitespace-nowrap">修改</span></button>
                    <button type="button" className="btn-ghost btn-sm whitespace-nowrap px-2 sm:px-3 text-red-700 hover:bg-red-50" disabled={busy || titles.length <= 1} onClick={() => void remove(t)}><Trash2 className="h-4 w-4" /><span className="sr-only sm:not-sr-only sm:whitespace-nowrap">刪除</span></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">修改職稱名稱時，已送出的團報名單中使用舊名稱的資料會一併改成新名稱；刪除職稱只會從選項移除，已送出的資料保留原本的職稱。</p>
    </div>
  );
}
