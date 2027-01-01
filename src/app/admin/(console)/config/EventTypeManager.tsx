'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Check, ClipboardList, Pencil, Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/client';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';

type Item = { key: string; label: string; template_id: string; base_key: string; sort_order: number; updated_at: string; events: number; base_label: string };

/** 參數設定 →「活動類型」頁籤：新增（複製某類型的 8 份問卷模板）、修改、刪除、調整順序 */
export function EventTypeManager({ initial }: { initial: Item[] }) {
  const [types, setTypes] = useState(initial);
  const [label, setLabel] = useState('');
  const [copyFrom, setCopyFrom] = useState(initial[0]?.key ?? '');
  const [editKey, setEditKey] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState<{ id: string; text: string } | null>(null);

  async function call<T extends { types: Item[] }>(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown, errId = '') {
    setBusy(true); setMsg(null); setErr(null);
    const r = await api<T>(url, method, body);
    setBusy(false);
    if (!r.ok) { setErr({ id: errId, text: r.error.message }); return null; }
    setTypes(r.data.types);
    return r.data;
  }

  async function add() {
    const v = label.trim();
    if (!v) { setErr({ id: 'new', text: '請輸入活動類型名稱' }); return; }
    const src = types.find((t) => t.key === copyFrom);
    if (await call('/api/v1/admin/event-types', 'POST', { label: v, copy_from: copyFrom }, 'new')) {
      setLabel('');
      setMsg({ ok: true, text: `已新增「${v}」，並複製「${src?.label ?? ''}」的 8 份問卷模板，可到「問卷模板管理」修改題目` });
    }
  }
  async function rename(t: Item) {
    const v = editLabel.trim();
    if (v === t.label) { setEditKey(''); return; }
    const r = await call<{ types: Item[]; updated: number }>(`/api/v1/admin/event-types/${t.key}`, 'PATCH', { label: v }, t.key);
    if (r) { setEditKey(''); setMsg({ ok: true, text: `已將「${t.label}」改為「${v}」${r.updated ? `，已建立的 ${fmtNum(r.updated)} 場活動一併更新` : ''}` }); }
  }
  async function remove(t: Item) {
    if (!confirm(`確定要刪除活動類型「${t.label}」？\n它的 8 份問卷模板也會一併刪除，且無法復原。`)) return;
    if (await call(`/api/v1/admin/event-types/${t.key}`, 'DELETE', undefined, t.key)) setMsg({ ok: true, text: `已刪除「${t.label}」` });
  }
  async function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= types.length) return;
    const keys = types.map((t) => t.key);
    [keys[i], keys[j]] = [keys[j], keys[i]];
    const prev = types;
    setTypes(keys.map((k) => prev.find((t) => t.key === k)!));
    if (!(await call('/api/v1/admin/event-types', 'PUT', { keys }))) setTypes(prev);
  }

  return (
    <div className="card space-y-5 p-5 sm:p-6">
      <p className="text-[15px] text-ink-soft">這裡的活動類型與順序，會套用到「督導區活動」與「分會活動」的「活動類型」下拉選單（後台新增／修改活動、前台分會申請新活動）。每個活動類型都有 8 份問卷模板（4 個問卷週期 × 2 種身分），可到「<Link href="/admin/templates" className="font-bold text-forest underline">問卷模板管理</Link>」修改。</p>

      <form className="grid gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <div>
          <label className="label" htmlFor="type-new">新增活動類型</label>
          <input id="type-new" className={cn('input min-h-[44px]', err?.id === 'new' && 'border-red-400')} placeholder="例如 淨灘護海洋" value={label} maxLength={40}
            onChange={(e) => { setLabel(e.target.value); setErr(null); }} />
        </div>
        <div>
          <label className="label" htmlFor="type-copy">問卷模板複製自</label>
          <select id="type-copy" className="input min-h-[44px]" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
            {types.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </div>
        <button type="submit" className="btn-primary min-h-[44px]" disabled={busy}><Plus className="h-4 w-4" />新增活動類型</button>
        {err?.id === 'new' && <p className="err sm:col-span-3">{err.text}</p>}
      </form>

      {msg && <p className={cn('rounded-xl px-4 py-2.5 font-bold', msg.ok ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>{msg.text}</p>}
      {err && err.id !== 'new' && !types.some((t) => t.key === err.id && editKey === t.key) && <p className="rounded-xl bg-red-50 px-4 py-2.5 font-bold text-red-700">{err.text}</p>}

      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="table-base">
          <thead><tr><th className="w-12 sm:w-16">順序</th><th>活動類型</th><th className="hidden w-32 text-right md:table-cell">已建立活動</th><th className="hidden w-44 lg:table-cell">更新日期</th><th className="w-px whitespace-nowrap sm:w-[340px]">操作</th></tr></thead>
          <tbody>
            {types.map((t, i) => (
              <tr key={t.key}>
                <td className="tabular-nums text-ink-mute">{i + 1}</td>
                <td>
                  {editKey === t.key ? (
                    <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void rename(t); }}>
                      <input autoFocus aria-label={`修改「${t.label}」`} className={cn('input min-h-[40px] w-full min-w-[8rem] max-w-[320px] py-1', err?.id === t.key && 'border-red-400')} value={editLabel} maxLength={40}
                        onChange={(e) => { setEditLabel(e.target.value); setErr(null); }} onKeyDown={(e) => { if (e.key === 'Escape') setEditKey(''); }} />
                      <button type="submit" className="btn-primary btn-sm whitespace-nowrap" disabled={busy}><Check className="h-4 w-4" />儲存</button>
                      <button type="button" className="btn-ghost btn-sm whitespace-nowrap" onClick={() => { setEditKey(''); setErr(null); }}><X className="h-4 w-4" />取消</button>
                      {err?.id === t.key && <p className="err w-full">{err.text}</p>}
                    </form>
                  ) : (
                    <div>
                      <span className="font-bold">{t.label}</span>
                      {t.base_key !== t.key && t.base_label && <span className="block text-[13px] text-ink-mute">預設題目同「{t.base_label}」</span>}
                      <span className="mt-0.5 block text-[13px] text-ink-mute md:hidden">已建立 {fmtNum(t.events)} 場活動</span>
                    </div>
                  )}
                </td>
                <td className="hidden text-right tabular-nums md:table-cell">{t.events ? `${fmtNum(t.events)} 場` : '—'}</td>
                <td className="hidden whitespace-nowrap tabular-nums text-ink-mute lg:table-cell">{t.updated_at ? fmtDateTime(t.updated_at) : '—'}</td>
                <td>
                  <div className="flex flex-nowrap items-center gap-0 sm:gap-1">
                    <button type="button" className="rounded-lg p-1.5 text-forest hover:bg-forest-50 disabled:opacity-30 sm:p-2" aria-label={`將「${t.label}」上移`} title="上移" disabled={busy || i === 0} onClick={() => void move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" className="rounded-lg p-1.5 text-forest hover:bg-forest-50 disabled:opacity-30 sm:p-2" aria-label={`將「${t.label}」下移`} title="下移" disabled={busy || i === types.length - 1} onClick={() => void move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" className="btn-ghost btn-sm whitespace-nowrap px-2 sm:px-3" disabled={busy} onClick={() => { setEditKey(t.key); setEditLabel(t.label); setErr(null); setMsg(null); }}><Pencil className="h-4 w-4" /><span className="sr-only sm:not-sr-only sm:whitespace-nowrap">修改</span></button>
                    <Link href={`/admin/templates?type=${t.key}`} className="btn-ghost btn-sm hidden whitespace-nowrap px-2 sm:inline-flex sm:px-3"><ClipboardList className="h-4 w-4" />問卷</Link>
                    <button type="button" className="btn-ghost btn-sm whitespace-nowrap px-2 text-red-700 hover:bg-red-50 sm:px-3" disabled={busy || types.length <= 1 || t.events > 0}
                      title={t.events > 0 ? `已有 ${t.events} 場活動使用，無法刪除` : '刪除'} onClick={() => void remove(t)}><Trash2 className="h-4 w-4" /><span className="sr-only sm:not-sr-only sm:whitespace-nowrap">刪除</span></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">修改名稱時，已建立活動的活動類型與問卷模板名稱會一併更新。已有活動使用的活動類型無法刪除；刪除時它的 8 份問卷模板也會一併刪除。</p>
    </div>
  );
}
