'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Pencil, Plus, Power, RotateCcw, Save, X } from 'lucide-react';
import { api } from '@/lib/client';
import type { Group } from '@/services/groups';
import type { GroupInput } from '@/lib/groups';
import { TW_CITIES, districtsOf } from '@/lib/tw-geo';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';
import { GroupImportPanel } from './GroupImportPanel';

const PAGE_SIZES = [20, 50, 100] as const;
const EMPTY: GroupInput = { name: '', zip: '', city: '', district: '', address: '' };
type Status = '' | 'on' | 'stopped';

/** 依縣市、鄉鎮市區的行政區順序排列，再依團體名稱 */
function geoOrder(a: Group, b: Group): number {
  const ci = (c: string) => { const i = TW_CITIES.indexOf(c); return i < 0 ? 99 : i; };
  const di = (g: Group) => { const i = districtsOf(g.city).indexOf(g.district); return i < 0 ? 999 : i; };
  return ci(a.city) - ci(b.city) || di(a) - di(b) || a.name.localeCompare(b.name, 'zh-Hant-TW');
}

export function GroupManager({ groups }: { groups: Group[] }) {
  const router = useRouter();
  const [f, setF] = useState({ city: '', district: '', name: '' });
  const [status, setStatus] = useState<Status>('');
  const [showInactive, setShowInactive] = useState(false);
  const [size, setSize] = useState<(typeof PAGE_SIZES)[number]>(20);
  const [page, setPage] = useState(0);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  // 剛停用／啟用的團體先留在畫面上，讓操作者看到狀態改變
  const [touched, setTouched] = useState<Set<string>>(new Set());
  // 新增或修改中的團體：id 為空字串表示新增
  const [edit, setEdit] = useState<{ id: string; v: GroupInput; errors: string[] } | null>(null);
  const [saving, setSaving] = useState(false);

  const done = (text: string) => { setMsg({ tone: 'ok', text }); router.refresh(); };
  const err = (text: string) => setMsg({ tone: 'err', text });

  // 縣市選單只列出有團體的縣市；地區跟著縣市連動
  const cities = useMemo(() => TW_CITIES.filter((c) => groups.some((g) => g.city === c)), [groups]);
  const districts = useMemo(() => (f.city ? districtsOf(f.city).filter((d) => groups.some((g) => g.city === f.city && g.district === d)) : []), [groups, f.city]);
  const setField = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v = e.target.value;
    setF(k === 'city' ? { ...f, city: v, district: '' } : { ...f, [k]: v }); setPage(0);
  };

  const filtered = useMemo(() => {
    const name = f.name.trim();
    return groups.filter((g) => (status ? (status === 'on' ? g.active : !g.active) : (showInactive || g.active || touched.has(g.id))) &&
      (!f.city || g.city === f.city) && (!f.district || g.district === f.district) &&
      (!name || g.name.includes(name) || g.address.includes(name) || g.zip.startsWith(name)))
      .sort(geoOrder);
  }, [groups, f, status, showInactive, touched]);
  const anyFilter = Object.values(f).some(Boolean) || !!status || showInactive;
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const cur = Math.min(page, pages - 1);
  const view = filtered.slice(cur * size, cur * size + size);
  const activeCount = groups.filter((g) => g.active).length;

  async function save() {
    if (!edit) return;
    setSaving(true);
    const r = edit.id
      ? await api<{ renamedBranches: number }>(`/api/v1/admin/groups/${edit.id}`, 'PATCH', { action: 'update', ...edit.v })
      : await api<{ id: string }>('/api/v1/admin/groups', 'POST', edit.v);
    setSaving(false);
    if (!r.ok) { const d = (r.error as { details?: string[] }).details; setEdit({ ...edit, errors: d?.length ? d : [r.error.message] }); return; }
    const renamed = edit.id && 'renamedBranches' in r.data && r.data.renamedBranches ? `，並更新 ${r.data.renamedBranches} 個分會的隸屬團體名稱` : '';
    setEdit(null);
    done(`${edit.v.name.trim()} 已${edit.id ? '修改' : '新增'}${renamed}`);
  }

  async function toggle(g: Group) {
    if (g.active && !confirm(`確定要停用「${g.name}」？${g.branches ? `\n有 ${g.branches} 個分會隸屬這個團體，分會資料不受影響。` : ''}`)) return;
    const r = await api(`/api/v1/admin/groups/${g.id}`, 'PATCH', { action: 'toggle', active: !g.active });
    if (r.ok) { setTouched(new Set(touched).add(g.id)); done(`${g.name} 已${g.active ? '停用' : '啟用'}`); } else err(r.error.message);
  }

  return (
    <div className="space-y-5">
      {msg && <div className={cn('flex items-center justify-between gap-3 rounded-xl px-4 py-3 font-bold', msg.tone === 'ok' ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>
        <span>{msg.text}</span><button onClick={() => setMsg(null)} aria-label="關閉"><X className="h-5 w-5" /></button></div>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[15px] text-ink-mute">啟用中 {fmtNum(activeCount)} 個團體・共 {fmtNum(groups.length)} 個</span>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-primary btn-sm min-h-[44px]" onClick={() => setEdit({ id: '', v: { ...EMPTY }, errors: [] })}><Plus className="h-4 w-4" />新增團體</button>
          <GroupImportPanel />
        </div>
      </div>

      {edit && <GroupEditor edit={edit} setEdit={setEdit} saving={saving} onSave={save} />}

      {/* 搜尋條件 */}
      <div className="card p-4">
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1.6fr)_minmax(0,0.8fr)_auto_auto]">
          <div>
            <label className="label" htmlFor="g-city">縣市</label>
            <select id="g-city" className="input min-h-[44px]" value={f.city} onChange={setField('city')}>
              <option value="">全部縣市</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="g-district">地區</label>
            <select id="g-district" className="input min-h-[44px]" value={f.district} onChange={setField('district')} disabled={!f.city}>
              <option value="">{f.city ? '全部地區' : '請先選縣市'}</option>
              {districts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="g-name">團體名稱／地址／郵遞區號</label>
            <input id="g-name" className="input min-h-[44px]" placeholder="輸入部分文字，如 普門寺、民權東路、104" value={f.name} onChange={setField('name')} />
          </div>
          <div>
            <label className="label" htmlFor="g-status">狀態</label>
            <select id="g-status" className="input min-h-[44px]" value={status} onChange={(e) => { setStatus(e.target.value as Status); setPage(0); }}>
              <option value="">全部</option><option value="on">啟用中</option><option value="stopped">已停用</option>
            </select>
          </div>
          <label className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap text-[15px] font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={showInactive} onChange={(e) => { setShowInactive(e.target.checked); setPage(0); }} />含停用</label>
          <button type="button" className="btn-ghost btn-sm min-h-[44px] whitespace-nowrap" disabled={!anyFilter}
            onClick={() => { setF({ city: '', district: '', name: '' }); setStatus(''); setShowInactive(false); setPage(0); }}>
            <RotateCcw className="h-4 w-4" />清除條件</button>
        </div>
      </div>

      <div className="rtable-wrap card overflow-x-auto">
        <table className="table-base rtable min-w-[1040px]">
          <thead><tr>
            <th>縣市</th><th>地區</th><th>郵遞區號</th><th>團體名稱</th><th>地址</th><th className="text-right">分會數</th>
            <th>狀態</th><th>操作</th><th>更新日期</th><th>停用日期</th>
          </tr></thead>
          <tbody>
            {view.map((g) => (
              <tr key={g.id} className={cn(!g.active && 'opacity-60', edit?.id === g.id && 'bg-sprout-50/60')}>
                <td className="whitespace-nowrap">{g.city}</td>
                <td className="whitespace-nowrap">{g.district}</td>
                <td className="whitespace-nowrap font-mono tabular-nums">{g.zip || '—'}</td>
                <td className="whitespace-nowrap font-bold">{g.name}</td>
                <td className="min-w-[220px]">{g.address || '—'}</td>
                <td className="text-right tabular-nums">{g.branches}</td>
                <td className="whitespace-nowrap">{g.active
                  ? <span className="badge whitespace-nowrap bg-sprout-50 text-sprout-700">啟用中</span>
                  : <span className="badge whitespace-nowrap bg-red-50 text-red-700">已停用</span>}</td>
                <td>
                  <div className="flex flex-nowrap gap-1 whitespace-nowrap">
                    <button className="btn-ghost btn-sm" onClick={() => { setEdit({ id: g.id, v: { name: g.name, zip: g.zip, city: g.city, district: g.district, address: g.address }, errors: [] }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil className="h-4 w-4" />修改</button>
                    <button className="btn-ghost btn-sm" onClick={() => toggle(g)}><Power className="h-4 w-4" />{g.active ? '停用' : '啟用'}</button>
                  </div>
                </td>
                <td className="whitespace-nowrap text-[14px] tabular-nums text-ink-soft">{g.updated_at ? fmtDateTime(g.updated_at) : '—'}</td>
                <td className="whitespace-nowrap text-[14px] tabular-nums">{g.deactivated_at
                  ? <span className="text-red-700">{fmtDateTime(g.deactivated_at)}<span className="block text-[12px] text-ink-mute">{g.deactivated_reason === 'manual' ? '手動停用' : '匯入檔未列'}</span></span>
                  : <span className="text-ink-mute">—</span>}</td>
              </tr>
            ))}
            {view.length === 0 && <tr><td colSpan={10} className="py-10 text-center text-ink-mute">沒有符合條件的團體</td></tr>}
          </tbody>
        </table>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[15px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-ink-mute">共 {fmtNum(filtered.length)} 個團體{filtered.length > 0 && `，第 ${fmtNum(cur * size + 1)}～${fmtNum(Math.min(filtered.length, cur * size + size))} 筆`}</span>
            <select className="input min-h-[40px] w-auto py-1" value={size} onChange={(e) => { setSize(Number(e.target.value) as (typeof PAGE_SIZES)[number]); setPage(0); }} aria-label="每頁筆數">
              {PAGE_SIZES.map((n) => <option key={n} value={n}>每 {n} 筆分頁</option>)}
            </select>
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

/** 新增／修改團體的表單 */
function GroupEditor({ edit, setEdit, saving, onSave }: {
  edit: { id: string; v: GroupInput; errors: string[] };
  setEdit: (e: { id: string; v: GroupInput; errors: string[] } | null) => void; saving: boolean; onSave: () => void;
}) {
  const set = (k: keyof GroupInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setEdit({ ...edit, errors: [], v: k === 'city' ? { ...edit.v, city: e.target.value, district: '' } : { ...edit.v, [k]: e.target.value } });
  return (
    <form className="card space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); onSave(); }}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[20px]">{edit.id ? `修改團體：${edit.v.name || '（未命名）'}` : '新增團體'}</h2>
        <button type="button" onClick={() => setEdit(null)} className="rounded-lg p-1 text-ink-mute hover:bg-canvas" aria-label="關閉"><X className="h-5 w-5" /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.7fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
        <div>
          <label className="label" htmlFor="ge-name">團體名稱 <span className="text-red-700">*</span></label>
          <input id="ge-name" className="input" required maxLength={60} value={edit.v.name} onChange={set('name')} placeholder="例如 佛光山普門寺" />
        </div>
        <div>
          <label className="label" htmlFor="ge-zip">郵遞區號（3+3）</label>
          <input id="ge-zip" className="input font-mono" inputMode="numeric" maxLength={6} value={edit.v.zip} onChange={set('zip')} placeholder="例如 105005" />
        </div>
        <div>
          <label className="label" htmlFor="ge-city">縣市 <span className="text-red-700">*</span></label>
          <select id="ge-city" className="input" required value={edit.v.city} onChange={set('city')}>
            <option value="">請選擇</option>
            {TW_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ge-district">地區 <span className="text-red-700">*</span></label>
          <select id="ge-district" className="input" required value={edit.v.district} onChange={set('district')} disabled={!edit.v.city}>
            <option value="">{edit.v.city ? '請選擇' : '請先選縣市'}</option>
            {districtsOf(edit.v.city).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <label className="label" htmlFor="ge-address">地址</label>
          <input id="ge-address" className="input" maxLength={200} value={edit.v.address} onChange={set('address')} placeholder="例如 臺北市松山區民權東路三段136號11樓" />
        </div>
      </div>
      {edit.id && <p className="hint">修改團體名稱時，隸屬這個團體的分會帳號也會一併改成新名稱。</p>}
      {edit.errors.length > 0 && <ul className="list-disc space-y-0.5 rounded-xl bg-red-50 px-8 py-3 text-[15px] font-bold text-red-700">{edit.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={saving}><Save className="h-4 w-4" />{saving ? '儲存中…' : edit.id ? '儲存修改' : '新增團體'}</button>
        <button type="button" className="btn-ghost" onClick={() => setEdit(null)} disabled={saving}>取消</button>
      </div>
    </form>
  );
}
