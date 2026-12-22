'use client';
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, Building2, Check, ChevronLeft, ChevronRight, Download, ExternalLink, KeyRound, MapPinned, Pencil, Plus, Search, Upload, X } from 'lucide-react';
import { api } from '@/lib/client';
import type { OrgBranch, OrgRegion } from '@/services/organization';
import { VERIFY_STATUSES, VERIFY_TONE } from '@/lib/org-shared';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';

const PAGE = 50;
type Draft = {
  code: string; isNew: boolean; name: string; region_id: string; verify_status: string; discrepancy: string; alt_name: string;
  basis: string; source_url: string; refsText: string; note: string; active: boolean;
};

const needsVerify = (b: OrgBranch) => b.verify_status !== '原有資料' || !!b.discrepancy;

export function OrgManager({ regions, branches }: { regions: OrgRegion[]; branches: OrgBranch[] }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [regionQ, setRegionQ] = useState('');
  const [status, setStatus] = useState('');
  const [onlyVerify, setOnlyVerify] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [editRegion, setEditRegion] = useState<{ id: string; name: string } | null>(null);
  const [newRegion, setNewRegion] = useState('');
  const [importPreview, setImportPreview] = useState<{ text: string; name: string; rows: number; regions: number; errors: string[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeBranches = branches.filter((b) => b.active);
  const stats = {
    regions: regions.filter((r) => r.active > 0).length,
    branches: activeBranches.length,
    toVerify: activeBranches.filter(needsVerify).length,
    login: activeBranches.filter((b) => b.login_enabled).length,
    withEvents: activeBranches.filter((b) => b.events > 0).length,
  };

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return branches.filter((b) =>
      (showInactive || b.active) &&
      (!region || b.region_id === region) &&
      (!status || b.verify_status === status) &&
      (!onlyVerify || needsVerify(b)) &&
      (!kw || [b.code, b.name, b.alt_name, b.region_name].some((x) => x.toLowerCase().includes(kw))));
  }, [branches, q, region, status, onlyVerify, showInactive]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const view = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const regionList = regions.filter((r) => (r.active > 0 || showInactive) && (!regionQ || r.name.includes(regionQ.trim())));

  const resetPage = () => setPage(0);
  const done = (text: string) => { setMsg({ ok: true, text }); router.refresh(); };
  const fail = (text: string) => setMsg({ ok: false, text });

  function openEdit(b: OrgBranch) {
    setErrors({});
    setDraft({ code: b.code, isNew: false, name: b.name, region_id: b.region_id, verify_status: b.verify_status, discrepancy: b.discrepancy,
      alt_name: b.alt_name, basis: b.basis, source_url: b.source_url, refsText: b.refs.join('\n'), note: b.note, active: b.active });
  }
  function openNew() {
    setErrors({});
    setDraft({ code: '', isNew: true, name: '', region_id: region || regions[0]?.id || '', verify_status: '原有資料', discrepancy: '', alt_name: '',
      basis: '', source_url: '', refsText: '', note: '', active: true });
  }

  async function saveDraft() {
    if (!draft) return;
    setBusy(true); setErrors({});
    const body = { code: draft.code, name: draft.name, region_id: draft.region_id, verify_status: draft.verify_status, discrepancy: draft.discrepancy,
      alt_name: draft.alt_name, basis: draft.basis, source_url: draft.source_url, note: draft.note, active: draft.active,
      refs: draft.refsText.split('\n').map((s) => s.trim()).filter(Boolean) };
    const r = draft.isNew ? await api('/api/v1/admin/organization', 'POST', body) : await api(`/api/v1/admin/organization/${draft.code}`, 'PUT', body);
    setBusy(false);
    if (!r.ok) { setErrors(r.error.fields ?? {}); return fail(r.error.message); }
    setDraft(null);
    done(draft.isNew ? `已新增 ${draft.code.toUpperCase()} ${draft.name}。如需讓分會登入，請到「分會帳號與聯絡人」核發驗證碼。` : `已更新 ${draft.code} ${draft.name}`);
  }

  async function pickFile(f: File | undefined) {
    if (!f) return;
    const text = await f.text();
    const res = await fetch('/api/v1/admin/organization/import?dryRun=1', { method: 'POST', body: text, headers: { 'Content-Type': 'text/csv' } });
    const j = await res.json().catch(() => null);
    if (fileRef.current) fileRef.current.value = '';
    if (!j?.ok) return fail(j?.error?.message ?? '檔案無法解析');
    setImportPreview({ text, name: f.name, rows: j.data.rows, regions: j.data.regions, errors: j.data.errors });
  }

  async function confirmImport() {
    if (!importPreview) return;
    setBusy(true);
    const res = await fetch('/api/v1/admin/organization/import', { method: 'POST', body: importPreview.text, headers: { 'Content-Type': 'text/csv' } });
    const j = await res.json().catch(() => null);
    setBusy(false);
    if (!j?.ok) return fail(j?.error?.message ?? '匯入失敗');
    setImportPreview(null);
    done(`匯入完成：新增督導區 ${j.data.regionsCreated} 個、新增分會 ${j.data.created} 個、更新分會 ${j.data.updated} 個（不會刪除既有分會）`);
  }

  return (
    <div className="space-y-5">
      {msg && (
        <div className={cn('flex items-start justify-between gap-3 rounded-xl px-4 py-3 font-bold', msg.ok ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>
          <span>{msg.text}</span><button onClick={() => setMsg(null)} aria-label="關閉"><X className="h-5 w-5" /></button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {[
          ['督導區', stats.regions, MapPinned, 'bg-forest-50 text-forest'],
          ['分會', stats.branches, Building2, 'bg-forest-50 text-forest'],
          ['待核實督導區', stats.toVerify, AlertTriangle, 'bg-gold-50 text-gold-700'],
          ['已開通登入', stats.login, KeyRound, 'bg-sprout-50 text-sprout-700'],
          ['已辦理活動', stats.withEvents, Check, 'bg-sprout-50 text-sprout-700'],
        ].map(([label, value, Icon, tone]) => {
          const I = Icon as typeof MapPinned;
          return (
            <div key={label as string} className="card flex items-center gap-3 p-3 sm:p-4">
              <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-11 sm:w-11', tone as string)}><I className="h-5 w-5" /></div>
              <div className="min-w-0"><div className="text-[13px] font-bold text-ink-soft sm:text-[14px]">{label as string}</div><div className="text-[22px] font-black sm:text-[24px]">{fmtNum(value as number)}</div></div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary btn-sm" onClick={openNew}><Plus className="h-4 w-4" />新增分會</button>
        <a className="btn-outline btn-sm" href="/api/v1/admin/organization/export"><Download className="h-4 w-4" />匯出組織 CSV</a>
        <button className="btn-outline btn-sm" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />匯入組織 CSV</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
        <span className="text-[14px] text-ink-mute">CSV 欄位與 organization.csv 相同；以分會代碼比對，新增或更新，不會刪除分會。</span>
      </div>

      {importPreview && (
        <div className="card border-gold p-5">
          <h3 className="text-[18px]">匯入預覽：{importPreview.name}</h3>
          <p className="mt-1 text-ink-soft">可匯入 <b>{importPreview.rows}</b> 個分會、<b>{importPreview.regions}</b> 個督導區。</p>
          {importPreview.errors.length > 0 && (
            <ul className="mt-2 max-h-40 overflow-auto rounded-lg bg-red-50 p-3 text-[14px] text-red-700">
              {importPreview.errors.slice(0, 30).map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}
          <div className="mt-3 flex gap-2">
            <button className="btn-primary btn-sm" disabled={busy || importPreview.errors.length > 0} onClick={confirmImport}>{busy ? '匯入中…' : '確認匯入'}</button>
            <button className="btn-ghost btn-sm" onClick={() => setImportPreview(null)}>取消</button>
          </div>
          {importPreview.errors.length > 0 && <p className="hint">請先修正錯誤列再匯入。</p>}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
        {/* 督導區清單 */}
        <aside className="card flex max-h-[760px] flex-col p-4">
          <div className="mb-2 flex items-center justify-between"><h2 className="text-[18px]">督導區</h2><span className="text-[14px] text-ink-mute">{regionList.length} 個</span></div>
          <input className="input mb-2 min-h-[42px] text-[15px]" placeholder="搜尋督導區" value={regionQ} onChange={(e) => setRegionQ(e.target.value)} />
          <button onClick={() => { setRegion(''); resetPage(); }}
            className={cn('mb-1 flex items-center justify-between rounded-lg px-3 py-2 text-left font-bold', !region ? 'bg-forest text-white' : 'hover:bg-canvas')}>
            <span>全部督導區</span><span className="text-[14px]">{stats.branches}</span>
          </button>
          <ul className="flex-1 space-y-0.5 overflow-auto pr-1">
            {regionList.map((r) => (
              <li key={r.id}>
                {editRegion?.id === r.id ? (
                  <form className="flex gap-1 py-1" onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api(`/api/v1/admin/regions/${r.id}`, 'PATCH', { name: editRegion.name });
                    if (res.ok) { setEditRegion(null); done(`督導區已更名為「${editRegion.name}」`); } else fail(res.error.message);
                  }}>
                    <input className="input min-h-[36px] flex-1 px-2 text-[15px]" value={editRegion.name} onChange={(e) => setEditRegion({ ...editRegion, name: e.target.value })} autoFocus />
                    <button className="rounded-lg bg-forest px-2 text-white" aria-label="儲存"><Check className="h-4 w-4" /></button>
                    <button type="button" className="rounded-lg px-2 hover:bg-canvas" onClick={() => setEditRegion(null)} aria-label="取消"><X className="h-4 w-4" /></button>
                  </form>
                ) : (
                  <div className={cn('group flex items-center gap-1 rounded-lg', region === r.id ? 'bg-forest text-white' : 'hover:bg-canvas', r.active === 0 && 'opacity-50')}>
                    <button className="flex flex-1 items-center justify-between px-3 py-2 text-left text-[15px]" onClick={() => { setRegion(r.id); resetPage(); }}>
                      <span className="font-bold">{r.name}</span>
                      <span className="flex items-center gap-1 text-[13px]">
                        {r.toVerify > 0 && <span className={cn('rounded-full px-1.5 font-bold', region === r.id ? 'bg-white/20' : 'bg-gold-50 text-gold-700')} title="待核實">{r.toVerify}</span>}
                        {r.active}
                      </span>
                    </button>
                    <button className="mr-1 hidden rounded p-1 group-hover:block" onClick={() => setEditRegion({ id: r.id, name: r.name })} aria-label={`更名 ${r.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <form className="mt-3 flex gap-1 border-t border-line pt-3" onSubmit={async (e) => {
            e.preventDefault();
            const res = await api('/api/v1/admin/regions', 'POST', { name: newRegion });
            if (res.ok) { setNewRegion(''); done(`已新增督導區「${newRegion}」`); } else fail(res.error.message);
          }}>
            <input className="input min-h-[40px] flex-1 text-[15px]" placeholder="新增督導區名稱" value={newRegion} onChange={(e) => setNewRegion(e.target.value)} />
            <button className="btn-primary btn-sm" disabled={newRegion.trim().length < 2} aria-label="新增督導區"><Plus className="h-4 w-4" /></button>
          </form>
        </aside>

        {/* 分會表格 */}
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-mute" />
              <input className="input min-h-[44px] pl-10" placeholder="搜尋代碼、分會名稱、培訓表名稱" value={q} onChange={(e) => { setQ(e.target.value); resetPage(); }} />
            </div>
            <select className="input min-h-[44px] w-auto" value={status} onChange={(e) => { setStatus(e.target.value); resetPage(); }} aria-label="核對狀態">
              <option value="">全部核對狀態</option>{VERIFY_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <label className="flex items-center gap-1.5 text-[15px] font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={onlyVerify} onChange={(e) => { setOnlyVerify(e.target.checked); resetPage(); }} />只看待核實</label>
            <label className="flex items-center gap-1.5 text-[15px] font-bold"><input type="checkbox" className="h-5 w-5 accent-forest" checked={showInactive} onChange={(e) => { setShowInactive(e.target.checked); resetPage(); }} />含停用</label>
          </div>
          <div className="rtable-wrap overflow-x-auto">
            <table className="table-base rtable min-w-[720px]">
              <thead><tr><th>分會代碼</th><th>分會名稱</th><th>督導區</th><th>核對狀態</th><th className="text-center">登入</th><th className="text-right">活動</th><th className="w-12"><span className="sr-only">編輯</span></th></tr></thead>
              <tbody>
                {view.map((b) => (
                  <tr key={b.id} className={cn('cursor-pointer', !b.active && 'opacity-50')} onClick={() => openEdit(b)}>
                    <td className="font-mono font-bold text-forest">{b.code}</td>
                    <td>
                      <div className="font-bold">{b.name}{!b.active && <span className="ml-2 badge bg-gray-100 text-ink-mute">停用</span>}</div>
                      {b.alt_name && <div className="text-[13px] text-ink-mute">培訓表名稱：{b.alt_name}</div>}
                    </td>
                    <td>{b.region_name}{b.discrepancy && <div className="text-[13px] text-gold-700">原始歧異：{b.discrepancy}</div>}</td>
                    <td><span className={cn('badge', VERIFY_TONE[b.verify_status] ?? 'bg-gray-100 text-ink-mute')} title={b.basis || undefined}>{b.verify_status}</span></td>
                    <td className="text-center">{b.login_enabled ? <Check className="mx-auto h-5 w-5 text-sprout" aria-label="已開通" /> : <span className="text-[13px] text-ink-mute">未開通</span>}</td>
                    <td className="text-right tabular-nums">{b.events || '—'}</td>
                    <td><button className="rounded-lg p-2 text-forest hover:bg-forest-50" onClick={(e) => { e.stopPropagation(); openEdit(b); }} aria-label={`編輯 ${b.code} ${b.name}`}><Pencil className="h-4 w-4" /></button></td>
                  </tr>
                ))}
                {view.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-ink-mute">沒有符合條件的分會</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[15px]">
            <span className="text-ink-mute">共 {fmtNum(filtered.length)} 個分會</span>
            <div className="flex items-center gap-2">
              <button className="btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="上一頁"><ChevronLeft className="h-4 w-4" /></button>
              <span className="tabular-nums">{page + 1} / {pages}</span>
              <button className="btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="下一頁"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </section>
      </div>

      {/* 編輯抽屜 */}
      {draft && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => setDraft(null)}>
          <div className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-[22px]">{draft.isNew ? '新增分會' : `編輯 ${draft.code}`}</h2>
              <button onClick={() => setDraft(null)} aria-label="關閉"><X /></button>
            </div>
            <div className="grid gap-4">
              <div className="grid grid-cols-[140px_1fr] gap-3">
                <div>
                  <label className="label">分會代碼</label>
                  <input className="input font-mono uppercase" value={draft.code} disabled={!draft.isNew} maxLength={4} placeholder="A261"
                    onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} />
                </div>
                <div>
                  <label className="label">分會名稱</label>
                  <input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  {errors.name && <p className="err">{errors.name}</p>}
                </div>
              </div>
              {!draft.isNew && <p className="hint -mt-2">分會代碼是活動歸屬與登入帳號的依據，建立後不可修改。</p>}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">督導區</label>
                  <select className="input" value={draft.region_id} onChange={(e) => setDraft({ ...draft, region_id: e.target.value })}>
                    {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">督導區核對狀態</label>
                  <select className="input" value={draft.verify_status} onChange={(e) => setDraft({ ...draft, verify_status: e.target.value })}>
                    {VERIFY_STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">培訓表不同名稱</label><input className="input" value={draft.alt_name} onChange={(e) => setDraft({ ...draft, alt_name: e.target.value })} /></div>
                <div><label className="label">原始歧異區別</label><input className="input" value={draft.discrepancy} onChange={(e) => setDraft({ ...draft, discrepancy: e.target.value })} placeholder="例如：新竹區、竹東區" /></div>
              </div>
              <div><label className="label">補入依據</label><textarea className="input min-h-[80px] py-2" value={draft.basis} onChange={(e) => setDraft({ ...draft, basis: e.target.value })} /></div>
              <div><label className="label">分會代碼與名稱來源</label><input className="input font-mono text-[14px]" value={draft.source_url} onChange={(e) => setDraft({ ...draft, source_url: e.target.value })} /></div>
              <div>
                <label className="label">督導區參考連結（每行一個）</label>
                <textarea className="input min-h-[100px] py-2 font-mono text-[13px]" value={draft.refsText} onChange={(e) => setDraft({ ...draft, refsText: e.target.value })} />
                {Object.entries(errors).filter(([k]) => k.startsWith('refs')).map(([k, v]) => <p key={k} className="err">{v}</p>)}
                <div className="mt-1 flex flex-wrap gap-2">
                  {draft.refsText.split('\n').filter((s) => /^https?:\/\//.test(s.trim())).map((u, i) => (
                    <a key={i} href={u.trim()} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-[14px] font-bold text-forest hover:underline">參考 {i + 1}<ExternalLink className="h-3.5 w-3.5" /></a>
                  ))}
                </div>
              </div>
              <div><label className="label">備註</label><input className="input" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></div>
              <label className="flex items-center gap-2 font-bold"><input type="checkbox" className="h-6 w-6 accent-forest" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />啟用此分會（停用後不會出現在前台選單，也無法登入）</label>
              {msg && !msg.ok && <p className="err">{msg.text}</p>}
              <div className="flex gap-2">
                <button className="btn-primary flex-1" disabled={busy} onClick={saveDraft}>{busy ? '儲存中…' : '儲存'}</button>
                <button className="btn-outline" onClick={() => setDraft(null)}>取消</button>
              </div>
              {!draft.isNew && (
                <p className="text-[14px] text-ink-mute">
                  最後更新：{fmtDateTime(branches.find((b) => b.code === draft.code)?.updated_at)}　·
                  <Link href={`/admin/branches?q=${draft.code}`} className="font-bold text-forest hover:underline">前往帳號與聯絡人設定</Link>
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
