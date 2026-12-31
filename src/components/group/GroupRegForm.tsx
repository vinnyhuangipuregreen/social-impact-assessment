'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Banknote, Bus, Check, Copy, Download, ClipboardList, FileSpreadsheet, Image as ImageIcon, Info, Landmark, Plus, Save, Shirt, Trash2, Upload, Users, X } from 'lucide-react';
import { api } from '@/lib/client';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';
import { type GroupFee, buildAccount } from '@/lib/group-fee';
import { DEFAULT_ROWS, GROUP_SHUTTLE, emptyMember, isBlankMember, missingFields, missingMessage, sizeOptions, streetOf, type GroupMember, type GroupRegInput, type TempleOption } from '@/lib/group';

export interface GroupFormProps {
  eventId: string; eventName: string; description?: string;
  region: { id: string; code: string; name: string; area: string };
  branches: { id: string; code: string; name: string }[];
  info: { shuttle: string; notes: string; need_fee: boolean; need_shirt: boolean; sizes: string[]; has_image: boolean; sizes_configured: boolean; image_v: string; group_start: string; group_end: string };
  initial: (Omit<GroupRegInput, 'members'> & { members: GroupMember[]; updated_at?: string; updated_by?: string }) | null;
  /** region：督導區團報專區；admin：後台代為新增／修改 */
  mode: 'region' | 'admin';
  temples: TempleOption[];
  /** 佛光會職稱選項（後台「參數設定」維護，依設定順序） */
  titles: string[];
  /** 功德金設定（帳號格式、單筆金額；不需要或尚未設定時為 null）與活動日期，用來算匯款帳號與金額 */
  fee: GroupFee | null; eventDate: string;
  readOnly?: boolean;
  saveUrl: string; templateUrl: string; parseUrl: string; backHref: string; doneHref: string;
}

/** 尺寸參考圖：可關閉的彈跳視窗（按 ✕、Esc 或點背景關閉） */
function ImageModal({ src, onClose }: { src: string; onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    closeBtn.current?.focus();
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="活動服尺寸參考圖" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="relative max-h-full w-full max-w-5xl rounded-2xl bg-white p-3 shadow-2xl sm:p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-3 pl-1">
          <h3 className="flex items-center gap-1.5 text-[17px]"><Shirt className="h-5 w-5 text-forest" />活動服尺寸參考圖</h3>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="關閉" className="btn-ghost btn-sm min-h-[44px]"><X className="h-5 w-5" />關閉</button>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="活動服尺寸參考圖" className="mx-auto h-auto max-h-[calc(100vh-140px)] w-full rounded-xl object-contain" />
      </div>
    </div>,
    document.body,
  );
}

const pad = (list: GroupMember[], n = DEFAULT_ROWS) => [...list, ...Array.from({ length: Math.max(0, n - list.length) }, emptyMember)];

export function GroupRegForm(p: GroupFormProps) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [h, setH] = useState({
    leader_name: p.initial?.leader_name ?? '', leader_email: p.initial?.leader_email ?? '', leader_phone: p.initial?.leader_phone ?? '',
    temple: p.initial?.temple ?? '', temple_city: p.initial?.temple_city ?? '', temple_district: p.initial?.temple_district ?? '', temple_address: p.initial?.temple_address ?? '',
  });
  const [rows, setRows] = useState<GroupMember[]>(() => pad(p.initial?.members ?? []));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [details, setDetails] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [zoom, setZoom] = useState(false);
  const ro = !!p.readOnly;
  const shirt = p.info.need_shirt;
  const sizes = sizeOptions(p.info.sizes);
  const imgSrc = `/api/v1/region-events/${p.eventId}/size-image?v=${p.info.image_v}`;
  const filled = rows.filter((m) => !isBlankMember(m)).length;
  // 7 個欄位都填寫才算完整名單，列入人數與金額；有填但沒填完的列提示缺哪些欄位
  const missing = rows.map((m) => missingFields(m, shirt));
  const complete = rows.filter((m, i) => !isBlankMember(m) && missing[i].length === 0).length;
  const incomplete = missing.map((f, i) => ({ seq: i + 1, f })).filter((x) => x.f.length > 0);
  const [checked, setChecked] = useState(false);
  const bad = (i: number, label: string) => checked && missing[i].includes(label) && 'border-red-400 bg-red-50';
  const needFee = p.info.need_fee;
  const account = p.fee ? buildAccount(p.fee.format, p.eventDate, p.region.code) : '';
  const amount = complete * (p.fee?.unit ?? 0);
  const [copied, setCopied] = useState(false);
  const copyAccount = async () => { try { await navigator.clipboard.writeText(account); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* 不支援時略過 */ } };
  const shuttle = rows.filter((m) => !isBlankMember(m) && m.shuttle === '需要').length;
  const setHead = (k: keyof typeof h) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setH({ ...h, [k]: e.target.value }); setErrors((x) => ({ ...x, [k]: '' })); };
  // 所屬別分院：從後台團體名單選擇，道場地址跟著帶入
  const mine = p.temples.filter((t) => t.mine), others = p.temples.filter((t) => !t.mine);
  const picked = p.temples.find((t) => t.name === h.temple);
  const legacyTemple = !!h.temple && !picked;
  const pickTemple = (name: string) => {
    const t = p.temples.find((x) => x.name === name);
    setH({ ...h, temple: name, temple_city: t?.city ?? '', temple_district: t?.district ?? '', temple_address: t ? streetOf(t) : '' });
    setErrors((x) => ({ ...x, temple: '', temple_city: '', temple_district: '', temple_address: '' }));
  };
  const setRow = (i: number, patch: Partial<GroupMember>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const pickBranch = (i: number, id: string) => { const b = p.branches.find((x) => x.id === id); setRow(i, { branch_id: id, branch_code: b?.code ?? '', branch_name: b?.name ?? '' }); };

  async function upload(f: File) {
    if (filled > 0 && !confirm(`上傳後會以檔案內容取代目前的 ${filled} 位名單，確定嗎？`)) { if (file.current) file.current.value = ''; return; }
    setBusy('upload'); setMsg(null); setDetails([]);
    const fd = new FormData(); fd.append('file', f); fd.append('region', p.region.id);
    let j: { ok: boolean; data?: { members: GroupMember[]; warnings: string[] }; error?: { message: string; details?: string[] } } | null = null;
    try { j = await (await fetch(p.parseUrl, { method: 'POST', body: fd, cache: 'no-store' })).json(); } catch { j = null; }
    setBusy(''); if (file.current) file.current.value = '';
    if (!j?.ok || !j.data) { setMsg({ ok: false, text: j?.error?.message ?? '上傳失敗，請稍後再試' }); setDetails(j?.error?.details ?? []); return; }
    setRows(pad(j.data.members));
    setDetails(j.data.warnings);
    setMsg({ ok: true, text: `已帶入 ${j.data.members.length} 位名單，請確認後按「${p.initial ? '儲存修改' : '送出團報'}」${j.data.warnings.length ? `（有 ${j.data.warnings.length} 列需要重新選擇分會）` : ''}` });
  }

  async function submit() {
    setChecked(true);
    if (incomplete.length) {
      setMsg({ ok: false, text: `團報名單有 ${incomplete.length} 列尚未填寫完整，請補齊後再送出` });
      setDetails(incomplete.slice(0, 50).map((x) => missingMessage(x.seq, x.f)));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setBusy('save'); setMsg(null); setErrors({}); setDetails([]);
    const members = rows.filter((m) => !isBlankMember(m));
    const r = await api<{ id: string; created: boolean; members: number }>(p.saveUrl, 'PUT', { ...h, members });
    setBusy('');
    if (!r.ok) {
      setErrors(r.error.fields ?? {});
      setDetails((r.error as { details?: string[] }).details ?? []);
      setMsg({ ok: false, text: r.error.message });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    router.push(`${p.doneHref}${p.doneHref.includes('?') ? '&' : '?'}saved=${r.data.members}`);
    router.refresh();
  }

  const E = ({ k }: { k: string }) => (errors[k] ? <p className="err">{errors[k]}</p> : null);
  const Field = ({ label, value }: { label: string; value: string }) => (
    <div><div className="label">{label}</div><div className="input flex items-center bg-paper font-bold text-forest">{value || '—'}</div></div>
  );

  return (
    <div className="space-y-6">
      {msg && <div role="alert" className={cn('rounded-xl px-4 py-3 font-bold', msg.ok ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>{msg.text}
        {details.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[14px] font-normal">{details.map((d, i) => <li key={i}>{d}</li>)}</ul>}</div>}

      <section className="card grid gap-5 p-6 sm:p-8 md:grid-cols-3">
        <h2 className="text-[19px] md:col-span-3">督導區資料</h2>
        <Field label="區協會名稱" value={p.region.area} />
        <Field label="督導區代號" value={p.region.code} />
        <Field label="督導區名稱" value={p.region.name} />
      </section>

      <section className="card grid gap-5 p-6 sm:p-8 md:grid-cols-2">
        <h2 className="text-[19px] md:col-span-2">督導長資料</h2>
        <div><label className="label" htmlFor="g-name">督導長姓名 *</label>
          <input id="g-name" className="input" value={h.leader_name} onChange={setHead('leader_name')} maxLength={30} disabled={ro} /><E k="leader_name" /></div>
        <div><label className="label" htmlFor="g-email">督導長電子郵件 *</label>
          <input id="g-email" type="email" className="input" value={h.leader_email} onChange={setHead('leader_email')} maxLength={120} disabled={ro} /><E k="leader_email" /></div>
        <div><label className="label" htmlFor="g-phone">督導長聯絡電話 *</label>
          <input id="g-phone" type="tel" className="input" value={h.leader_phone} onChange={setHead('leader_phone')} maxLength={30} disabled={ro} /><E k="leader_phone" /></div>
        <div><label className="label" htmlFor="g-temple">所屬別分院 *</label>
          <select id="g-temple" className="input" value={h.temple} disabled={ro} onChange={(e) => pickTemple(e.target.value)}>
            <option value="">請選擇所屬別分院</option>
            {legacyTemple && <option value={h.temple}>{h.temple}（目前不在團體名單，請重新選擇）</option>}
            {mine.length > 0 && <optgroup label="本督導區分會所屬團體">{mine.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}</optgroup>}
            <optgroup label={mine.length ? '其他團體' : '團體名單'}>{others.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}</optgroup>
          </select><E k="temple" /></div>
        <div className="md:col-span-2">
          <div className="label">道場地址 *<span className="ml-2 text-[14px] font-normal text-ink-mute">依所屬別分院自動帶入</span></div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2.2fr)]">
            <input aria-label="縣市" className="input bg-canvas" readOnly tabIndex={-1} value={h.temple_city} placeholder="縣市" />
            <input aria-label="地區" className="input bg-canvas" readOnly tabIndex={-1} value={h.temple_district} placeholder="地區" />
            <input aria-label="地址" className="input bg-canvas" readOnly tabIndex={-1} value={h.temple_address} placeholder="選擇所屬別分院後自動帶入" />
          </div>
          {picked?.zip && <p className="mt-1.5 text-[14px] text-ink-mute">郵遞區號 {picked.zip}</p>}
          <p className="mt-1.5 text-[15px] font-bold text-red-600">收據統一寄送至道場</p>
        </div>
      </section>

      {(needFee || incomplete.length > 0) && <section className="card p-6 sm:p-8" aria-label={needFee ? '匯款資訊' : '名單檢核'}>
        <h2 className="mb-4 text-[19px]">{needFee ? '匯款資訊' : '名單檢核'}</h2>
        {needFee && (p.fee ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-line bg-paper p-4">
            <div className="label flex items-center gap-1.5"><Landmark className="h-4 w-4 text-forest" />匯款帳號</div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[22px] font-black tracking-wider text-forest tabular-nums sm:text-[24px]">{account || '—'}</span>
              {account && <button type="button" onClick={copyAccount} className="btn-ghost btn-sm min-h-[40px]" aria-label="複製匯款帳號">
                {copied ? <><Check className="h-4 w-4" />已複製</> : <><Copy className="h-4 w-4" />複製</>}</button>}
            </div>
            <p className="mt-1 text-[14px] text-ink-mute">共 {account.length} 碼，每個督導區、每場活動各有專屬帳號</p>
          </div>
          <div className="rounded-2xl border border-line bg-paper p-4">
            <div className="label flex items-center gap-1.5"><Banknote className="h-4 w-4 text-forest" />金額</div>
            <div className="font-black text-[22px] text-forest tabular-nums sm:text-[24px]">NT$ {fmtNum(amount)}</div>
            <p className="mt-1 text-[14px] text-ink-mute">完整名單 {fmtNum(complete)} 位 × 功德金 NT$ {fmtNum(p.fee.unit)}</p>
          </div>
        </div>
        ) : <p className="rounded-xl bg-canvas px-4 py-3 text-ink-mute">功德金尚未設定，如需協助請聯繫總會。</p>)}
        {incomplete.length > 0 && (
          <div className="mt-4 rounded-xl bg-gold-50 px-4 py-3 text-[15px] text-[#6B5314]" role="status">
            <p className="flex items-center gap-1.5 font-bold"><AlertTriangle className="h-4 w-4 shrink-0" />{needFee && p.fee ? '以下名單尚未填寫完整，未列入金額計算：' : '以下名單尚未填寫完整：'}</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-6">
              {incomplete.slice(0, 10).map((x) => <li key={x.seq}>{missingMessage(x.seq, x.f)}</li>)}
              {incomplete.length > 10 && <li>另有 {incomplete.length - 10} 列尚未填寫完整</li>}
            </ul>
          </div>
        )}
      </section>}

      <section className="card grid gap-5 p-6 sm:p-8 lg:grid-cols-2">
        <h2 className="text-[19px] lg:col-span-2">活動資訊</h2>
        <div className="space-y-4">
          <div><div className="label flex items-center gap-1.5"><Info className="h-4 w-4 text-forest" />活動內容</div><p className="whitespace-pre-wrap text-[16px] leading-relaxed">{p.description?.trim() || '—'}</p></div>
          <div><div className="label flex items-center gap-1.5"><Bus className="h-4 w-4 text-forest" />接駁地點</div><p className="whitespace-pre-wrap text-[16px] leading-relaxed">{p.info.shuttle.trim() || '—'}</p></div>
          <div><div className="label flex items-center gap-1.5"><ClipboardList className="h-4 w-4 text-forest" />團報須知</div><p className="whitespace-pre-wrap text-[16px] leading-relaxed">{p.info.notes.replace(/^\s*\n/, '').trimEnd().replace(/^[ \t\u3000]+/gm, '') || '—'}</p></div>
        </div>
        <div>
          <div className="label flex items-center gap-1.5"><Shirt className="h-4 w-4 text-forest" />活動服尺寸</div>
          {!shirt ? <p className="text-[16px] text-ink-soft">本活動不提供活動服，團報名單不需填寫活動服尺寸。</p> : <>
          {p.info.sizes_configured
            ? <div className="flex flex-wrap gap-1.5">{p.info.sizes.map((s) => <span key={s} className="badge bg-forest-50 text-forest">{s}</span>)}</div>
            : <p className="text-[15px] text-ink-mute">活動服尺寸尚未設定，如需協助請聯繫總會。</p>}
          {p.info.has_image ? (
            <button type="button" onClick={() => setZoom(true)} className="mt-3 block cursor-zoom-in text-left" aria-label="放大活動服尺寸參考圖">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imgSrc} alt="活動服尺寸參考圖" className="max-h-[320px] rounded-xl border border-line object-contain" />
              <span className="mt-1 flex items-center gap-1 text-[14px] text-forest"><ImageIcon className="h-4 w-4" />點圖片可放大</span>
            </button>
          ) : <p className="mt-2 text-[14px] text-ink-mute">尚未提供尺寸參考圖</p>}
          </>}
        </div>
      </section>

      <section className="card p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[19px]"><Users className="h-5 w-5 text-forest" />團報名單
            <span className="text-[15px] font-normal text-ink-mute">已填 {filled} 位・完整 {complete} 位{shuttle ? `・需要接駁 ${shuttle} 位` : ''}</span></h2>
          {!ro && <div className="flex flex-wrap gap-2">
            <a href={p.templateUrl} className="btn-ghost btn-sm min-h-[44px]"><Download className="h-4 w-4" />團報名單範例檔</a>
            <input ref={file} type="file" accept=".xlsx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
            <button type="button" className="btn-outline btn-sm min-h-[44px]" disabled={!!busy} onClick={() => file.current?.click()}>
              <Upload className="h-4 w-4" />{busy === 'upload' ? '讀取中…' : '上傳 Excel 名單'}</button>
          </div>}
        </div>
        {!ro && <p className="mb-3 flex items-start gap-1.5 text-[14px] text-ink-mute"><FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0" />可直接在下表填寫，或下載範例檔填好後上傳（上傳會取代目前名單）。空白列不會送出。</p>}
        <div className="rtable-wrap overflow-x-auto">
          <table className={cn('table-base rtable rtable-form', shirt ? 'min-w-[1200px]' : 'min-w-[1010px]')}>
            <thead><tr><th className="w-12">序號</th><th className="w-[230px]">分會</th><th>姓名</th><th className="w-20">年齡</th><th className="w-[140px]">手機號碼</th>
              <th className="w-[140px]">佛光會職稱</th>{shirt && <th className="w-[190px]">活動服尺寸</th>}<th className="w-[140px]">是否需要接駁</th>{!ro && <th className="w-12"></th>}</tr></thead>
            <tbody>
              {rows.map((m, i) => (
                <tr key={i}>
                  <td className="text-center tabular-nums text-ink-mute">{i + 1}</td>
                  <td>{ro ? <span>{m.branch_code} {m.branch_name}</span> : (
                    <select aria-label={`第 ${i + 1} 列分會`} className={cn('input min-h-[40px] py-1 text-[15px]', bad(i, '分會'))} value={m.branch_id} onChange={(e) => pickBranch(i, e.target.value)}>
                      <option value="">{m.branch_code && !m.branch_id ? `（${m.branch_code || m.branch_name}）請重新選擇` : '請選擇分會'}</option>
                      {p.branches.map((b) => <option key={b.id} value={b.id}>{`${b.code} ${b.name}`}</option>)}
                    </select>)}</td>
                  <td>{ro ? m.name : <input aria-label={`第 ${i + 1} 列姓名`} className={cn('input min-h-[40px] py-1 text-[15px]', bad(i, '姓名'))} value={m.name} maxLength={30} onChange={(e) => setRow(i, { name: e.target.value })} />}</td>
                  <td>{ro ? (m.age ?? '') : <input aria-label={`第 ${i + 1} 列年齡`} className={cn('input min-h-[40px] py-1 text-[15px]', bad(i, '年齡'))} inputMode="numeric" value={m.age ?? ''}
                    onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 3); setRow(i, { age: v ? Number(v) : null }); }} />}</td>
                  <td>{ro ? m.phone : <input aria-label={`第 ${i + 1} 列手機號碼`} className={cn('input min-h-[40px] py-1 text-[15px]', bad(i, '手機號碼'))} inputMode="tel" value={m.phone} maxLength={12}
                    placeholder="0912345678" onChange={(e) => setRow(i, { phone: e.target.value.replace(/[^\d]/g, '') })} />}</td>
                  {((shirt ? ['title', 'shirt_size', 'shuttle'] : ['title', 'shuttle']) as ('title' | 'shirt_size' | 'shuttle')[]).map((k) => (
                    <td key={k}>{ro ? m[k] : (
                      <select aria-label={`第 ${i + 1} 列${k === 'title' ? '佛光會職稱' : k === 'shirt_size' ? '活動服尺寸' : '是否需要接駁'}`}
                        className={cn('input min-h-[40px] py-1 text-[15px]', bad(i, k === 'title' ? '佛光會職稱' : k === 'shirt_size' ? '活動服尺寸' : '是否需要接駁'))}
                        value={m[k]} onChange={(e) => setRow(i, { [k]: e.target.value })}>
                        <option value="">請選擇</option>
                        {(k === 'title' ? (m.title && !p.titles.includes(m.title) ? [...p.titles, m.title] : p.titles) : k === 'shirt_size' ? sizes : GROUP_SHUTTLE).map((o) => <option key={o}>{o}</option>)}
                      </select>)}</td>
                  ))}
                  {!ro && <td><button type="button" className="rounded-lg p-2 text-ink-mute hover:bg-red-50 hover:text-red-700" aria-label={`刪除第 ${i + 1} 列`}
                    onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : [emptyMember()]))}><Trash2 className="h-4 w-4" /></button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!ro && <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-ghost btn-sm" onClick={() => setRows((rs) => [...rs, emptyMember()])}><Plus className="h-4 w-4" />新增 1 列</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setRows((rs) => [...rs, ...Array.from({ length: 5 }, emptyMember)])}><Plus className="h-4 w-4" />新增 5 列</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setRows((rs) => { const kept = rs.filter((m) => !isBlankMember(m)); return kept.length ? kept : [emptyMember()]; })}>移除空白列</button>
        </div>}
      </section>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 p-4 shadow-lg backdrop-blur">
        <span className="text-[15px] text-ink-mute">
          {p.initial?.updated_at ? `最後更新 ${fmtDateTime(p.initial.updated_at)}${p.initial.updated_by === 'admin' ? '（後台）' : ''}・` : ''}
          {p.mode === 'region' ? `團報期間內可回來修改（${p.info.group_start.replace(/-/g, '/')}～${p.info.group_end.replace(/-/g, '/')}）` : '後台修改不受團報期間限制'}
        </span>
        <div className="flex gap-2">
          <Link href={p.backHref} className="btn-outline btn-sm"><ArrowLeft className="h-4 w-4" />{ro ? '返回' : '取消'}</Link>
          {!ro && <button type="button" className="btn-primary btn-sm" disabled={!!busy || filled === 0} onClick={submit}>
            <Save className="h-4 w-4" />{busy === 'save' ? '送出中…' : p.initial ? '儲存修改' : '送出團報'}{complete ? `（${complete} 位${p.fee ? `・NT$ ${fmtNum(amount)}` : ''}）` : ''}</button>}
        </div>
      </div>
      {filled === 0 && !ro && <p className="flex items-center gap-1.5 text-[14px] text-gold-700"><AlertTriangle className="h-4 w-4" />請至少填寫 1 位團報名單</p>}
      {zoom && <ImageModal src={imgSrc} onClose={() => setZoom(false)} />}
    </div>
  );
}
