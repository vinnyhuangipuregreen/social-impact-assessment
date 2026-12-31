'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, GripVertical, ImagePlus, Plus, Save, X } from 'lucide-react';
import { api } from '@/lib/client';
import { DEFAULT_SIZES, NO_SHIRT } from '@/lib/group';
import { cn, fmtDateTime } from '@/lib/util';

type T = { key: string; label: string; sizes: string[]; has_image: boolean; configured: boolean; updated_at: string };

/** 參數設定 →「活動服尺寸」頁籤：先選活動類型，再設定該類型的活動服尺寸（順序）與尺寸參考圖 */
export function SizeManager({ types, initialKey }: { types: T[]; initialKey: string }) {
  const router = useRouter();
  const [list, setList] = useState(types);
  const [key, setKey] = useState(initialKey);
  const cur = list.find((t) => t.key === key) ?? null;
  const [sizes, setSizes] = useState<string[]>([]);
  const [newSize, setNewSize] = useState('');
  const [image, setImage] = useState<string | null>(null); // null＝不變、'remove'＝刪除、data URL＝新上傳
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    setSizes(cur ? (cur.configured ? cur.sizes : [...DEFAULT_SIZES]) : []);
    setImage(null); setNewSize(''); setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const hasImage = image ? image !== 'remove' : !!cur?.has_image;
  const dirty = !!cur && (!cur.configured || JSON.stringify(sizes) !== JSON.stringify(cur.sizes) || image !== null);
  const moveSize = (from: number, to: number) => {
    if (to < 0 || to >= sizes.length || from === to) return;
    const next = [...sizes]; const [v] = next.splice(from, 1); next.splice(to, 0, v); setSizes(next); setMsg(null);
  };
  const addSize = () => {
    const v = newSize.trim();
    if (/[,，"]/.test(v)) { setErr('尺寸名稱不能包含逗號或雙引號'); return; }
    if (v && v !== NO_SHIRT && !sizes.includes(v)) setSizes([...sizes, v]);
    setNewSize(''); setMsg(null); setErr('');
  };
  function pickImage(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setErr('參考圖片只接受 JPG、PNG 或 WebP'); return; }
    if (file.size > 2 * 1024 * 1024) { setErr('參考圖片需在 2 MB 以內'); return; }
    const rd = new FileReader(); rd.onload = () => { setImage(String(rd.result)); setErr(''); setMsg(null); }; rd.readAsDataURL(file);
  }
  function choose(k: string) {
    if (dirty && cur?.configured && !confirm('目前的修改尚未儲存，確定要切換活動類型？')) return;
    setKey(k); setMsg(null);
    router.replace(`/admin/config?tab=sizes${k ? `&type=${k}` : ''}`, { scroll: false });
  }
  async function save() {
    if (!cur) return;
    if (!sizes.length) { setErr('請至少設定一個活動服尺寸'); return; }
    setBusy(true); setMsg(null); setErr('');
    const r = await api<T>(`/api/v1/admin/type-sizes/${cur.key}`, 'PUT', { sizes, ...(image ? { size_image: image } : {}) });
    setBusy(false);
    if (!r.ok) { setErr(r.error.message); return; }
    setList((l) => l.map((t) => (t.key === cur.key ? r.data : t)));
    setSizes(r.data.sizes); setImage(null);
    setMsg({ ok: true, text: `已儲存「${cur.label}」的活動服尺寸，使用此活動類型的督導區活動立即套用` });
  }

  return (
    <div className="card space-y-5 p-5 sm:p-6">
      <p className="text-[15px] text-ink-soft">請先選擇活動類型，再設定該活動類型的活動服尺寸與尺寸參考圖。督導區活動選「需要活動服」時，前台團報名單的尺寸選單依這裡的順序排列，並在最後加上「{NO_SHIRT}」。</p>
      <div className="max-w-md">
        <label className="label" htmlFor="size-type">活動類型 *</label>
        <select id="size-type" className="input min-h-[46px]" value={key} onChange={(e) => choose(e.target.value)}>
          <option value="">請選擇活動類型</option>
          {list.map((t) => <option key={t.key} value={t.key}>{t.label}{t.configured ? '' : '（尚未設定）'}</option>)}
        </select>
      </div>

      {!cur ? <p className="rounded-xl bg-canvas px-4 py-6 text-center text-ink-mute">請先選擇活動類型</p> : (
        <div className="space-y-4 rounded-xl border border-line p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[18px]">「{cur.label}」的活動服尺寸</h3>
            <span className="text-[14px] text-ink-mute">{cur.configured ? `最後更新 ${fmtDateTime(cur.updated_at)}` : '尚未設定，以下為預設尺寸，儲存後生效'}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sizes.map((s, i) => (
              <span key={s} draggable
                onDragStart={(e) => { setDragIdx(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s); }}
                onDragOver={(e) => { e.preventDefault(); if (dragIdx !== null && dragIdx !== i) { moveSize(dragIdx, i); setDragIdx(i); } }}
                onDrop={(e) => e.preventDefault()} onDragEnd={() => setDragIdx(null)}
                title="拖曳可調整順序"
                className={cn('inline-flex cursor-grab items-center gap-0.5 rounded-full border border-forest/30 bg-forest-50 py-1 pl-1 pr-1 font-bold text-forest active:cursor-grabbing',
                  dragIdx === i && 'opacity-50 ring-2 ring-sprout')}>
                <GripVertical className="h-3.5 w-3.5 text-forest/40" aria-hidden />
                <button type="button" aria-label={`${s} 往前移`} className="rounded-full p-0.5 hover:bg-white disabled:opacity-25" onClick={() => moveSize(i, i - 1)} disabled={i === 0}><ChevronLeft className="h-3.5 w-3.5" /></button>
                <span className="px-1">{s}</span>
                <button type="button" aria-label={`${s} 往後移`} className="rounded-full p-0.5 hover:bg-white disabled:opacity-25" onClick={() => moveSize(i, i + 1)} disabled={i === sizes.length - 1}><ChevronRight className="h-3.5 w-3.5" /></button>
                <button type="button" aria-label={`移除 ${s}`} className="rounded-full p-1 hover:bg-white" onClick={() => { setSizes(sizes.filter((x) => x !== s)); setMsg(null); }} disabled={sizes.length <= 1}><X className="h-3.5 w-3.5" /></button></span>
            ))}
            <span className="inline-flex items-center gap-1">
              <input aria-label="新增尺寸" className="input min-h-[40px] w-28 py-1" placeholder="如 6L" value={newSize} maxLength={20}
                onChange={(e) => setNewSize(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSize(); } }} />
              <button type="button" className="btn-ghost btn-sm whitespace-nowrap" onClick={addSize} disabled={!newSize.trim()}><Plus className="h-4 w-4" />新增尺寸</button>
            </span>
          </div>
          <p className="hint">目前順序：{sizes.join('、')}（共 {sizes.length} 種）。可增減，拖曳或按 ‹ › 調整順序。</p>

          <div className="flex flex-wrap items-start gap-3">
            <label className="btn-outline btn-sm cursor-pointer"><ImagePlus className="h-4 w-4" />{hasImage ? '更換尺寸參考圖片' : '上傳活動服尺寸參考圖片'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {hasImage && <button type="button" className="btn-ghost btn-sm text-red-700" onClick={() => { setImage('remove'); setMsg(null); }}><X className="h-4 w-4" />移除圖片</button>}
            <span className="hint mt-2">JPG、PNG 或 WebP，2 MB 以內</span>
          </div>
          {hasImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="活動服尺寸參考圖" className="max-h-[300px] rounded-xl border border-line object-contain"
              src={image && image !== 'remove' ? image : `/api/v1/event-types/${cur.key}/size-image?v=${cur.updated_at.replace(/\D/g, '')}`} />
          )}

          {err && <p className="rounded-xl bg-red-50 px-4 py-2.5 font-bold text-red-700">{err}</p>}
          {msg && <p className={cn('rounded-xl px-4 py-2.5 font-bold', msg.ok ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>{msg.text}</p>}
          <button type="button" className="btn-primary" disabled={busy || !dirty} onClick={() => void save()}>
            <Save className="h-4 w-4" />{busy ? '儲存中…' : dirty ? '儲存活動服尺寸' : '尚未變更'}</button>
        </div>
      )}
    </div>
  );
}
