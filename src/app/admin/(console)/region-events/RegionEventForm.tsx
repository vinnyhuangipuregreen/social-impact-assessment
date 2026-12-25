'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, ChevronLeft, ChevronRight, GripVertical, ImagePlus, Lock, Plus, Save, X } from 'lucide-react';
import { api } from '@/lib/client';
import { EVENT_TYPES } from '@/lib/types';
import { TW_CITIES, districtsOf } from '@/lib/tw-geo';
import { STAGE_WINDOW } from '@/lib/timelock';
import { dayText } from '@/lib/lifecycle';
import { cn } from '@/lib/util';
import { DEFAULT_SIZES, NO_SHIRT } from '@/lib/group';
import { TypeTemplateInfo } from '@/components/TypeTemplateInfo';

interface TplOpt { id: string; name: string; description: string; active: boolean }
export interface RegionEventFormValue {
  name: string; type: string; event_date: string; expected_count: number; budget: number;
  city: string; district: string; description: string; template_id: string;
  group_start: string; group_end: string; group_active: boolean; shuttle: string; notes: string; sizes: string[]; has_image: boolean;
}

/** 後台新增／修改督導區活動：活動資訊＋團報期間、活動狀態、接駁地點、團報須知、活動服尺寸與參考圖 */
export function RegionEventForm({ mode, id, initial, templates, responses = 0 }: {
  mode: 'create' | 'edit'; id?: string; initial?: RegionEventFormValue; templates: TplOpt[]; responses?: number;
}) {
  const router = useRouter();
  const known = (EVENT_TYPES as readonly string[]).includes(initial?.type ?? '');
  const [f, setF] = useState({
    name: initial?.name ?? '',
    type: initial?.type ?? (EVENT_TYPES[0] as string),
    event_date: initial?.event_date ?? '', expected_count: initial ? String(initial.expected_count) : '', budget: initial ? String(initial.budget) : '',
    city: initial?.city ?? '', district: initial?.district ?? '', description: initial?.description ?? '',
    template_id: initial?.template_id ?? templates.find((t) => t.active)?.id ?? '',
    group_start: initial?.group_start ?? '', group_end: initial?.group_end ?? '', shuttle: initial?.shuttle ?? '', notes: initial?.notes ?? '',
  });
  const [active, setActive] = useState(initial?.group_active ?? true);
  const [sizes, setSizes] = useState<string[]>(initial?.sizes?.length ? initial.sizes : [...DEFAULT_SIZES]);
  const [newSize, setNewSize] = useState('');
  // 參考圖：null＝不變、'remove'＝刪除、data URL＝新上傳
  const [image, setImage] = useState<string | null>(null);
  const hasImage = image ? image !== 'remove' : !!initial?.has_image;
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const moveSize = (from: number, to: number) => {
    if (to < 0 || to >= sizes.length || from === to) return;
    const next = [...sizes]; const [v] = next.splice(from, 1); next.splice(to, 0, v); setSizes(next);
  };
  const addSize = () => { const v = newSize.trim(); if (v && v !== NO_SHIRT && !sizes.includes(v)) setSizes([...sizes, v]); setNewSize(''); };
  function pickImage(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { setErrors((x) => ({ ...x, size_image: '只接受 JPG、PNG 或 WebP' })); return; }
    if (file.size > 2 * 1024 * 1024) { setErrors((x) => ({ ...x, size_image: '圖片需在 2 MB 以內' })); return; }
    const rd = new FileReader(); rd.onload = () => { setImage(String(rd.result)); setErrors((x) => ({ ...x, size_image: '' })); }; rd.readAsDataURL(file);
  }
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const tplLocked = mode === 'edit' && responses > 0;
  const dateChanged = mode === 'edit' && initial && f.event_date !== initial.event_date;
  const tplChoices = templates.filter((t) => t.active || t.id === f.template_id);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErrors({}); setMsg('');
    const body = {
      name: f.name, type: f.type, event_date: f.event_date,
      expected_count: Number(f.expected_count), budget: Number(f.budget || 0), city: f.city, district: f.district,
      description: f.description, template_id: f.template_id,
      group_start: f.group_start, group_end: f.group_end, group_active: active, shuttle: f.shuttle, notes: f.notes, sizes,
      ...(image ? { size_image: image } : {}),
    };
    const r = mode === 'create'
      ? await api<{ id: string }>('/api/v1/admin/region-events', 'POST', body)
      : await api<{ changed: number; rescheduled: number }>(`/api/v1/admin/region-events/${id}`, 'PUT', body);
    setBusy(false);
    if (!r.ok) { setErrors(r.error.fields ?? {}); setMsg(r.error.message); return; }
    const target = mode === 'create' ? (r.data as { id: string }).id : id;
    router.push(`/admin/region-events/${target}?${mode === 'create' ? 'created' : 'saved'}=1`);
    router.refresh();
  }

  const E = ({ k }: { k: string }) => (errors[k] ? <p className="err">{errors[k]}</p> : null);

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <section className="card grid gap-5 p-6 sm:p-8 md:grid-cols-2">
        <h2 className="text-[19px] md:col-span-2">活動資訊</h2>
        <div className="md:col-span-2">
          <label className="label" htmlFor="name">活動名稱 *</label>
          <input id="name" className="input" value={f.name} onChange={set('name')} maxLength={60} />
          <E k="name" />
        </div>
        <div>
          <label className="label" htmlFor="type">活動類型 *</label>
          <select id="type" className="input" value={f.type} onChange={set('type')} disabled={tplLocked}>
            {!known && initial && <option value={initial.type}>{initial.type}（舊類型）</option>}
            {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          {tplLocked && <p className="hint">已有 {responses} 份填答，活動類型與問卷題目已鎖定。</p>}
          <E k="type" />
        </div>
        <div>
          <label className="label" htmlFor="date">活動日期 *</label>
          <input id="date" type="date" className="input" value={f.event_date} onChange={set('event_date')} />
          {dateChanged ? (
            <p className="mt-1 flex items-start gap-1.5 text-[14px] text-[#8a6a12]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />改日期後，T1～T3 的解鎖日與尚未發送的 LINE 提醒會依新日期重新計算。</p>
          ) : (
            <p className="hint">T1 於{dayText(STAGE_WINDOW.T1.from ?? 0)}解鎖；T2、T3 於活動後第 {STAGE_WINDOW.T2.from}、{STAGE_WINDOW.T3.from} 天解鎖。後台可補登過去日期。</p>
          )}
          <E k="event_date" />
        </div>
        <div>
          <label className="label" htmlFor="cnt">預估參加人數 *</label>
          <input id="cnt" type="number" min={1} className="input" value={f.expected_count} onChange={set('expected_count')} />
          <E k="expected_count" />
        </div>
        <div>
          <label className="label" htmlFor="budget">活動投入資源（NT$）</label>
          <input id="budget" type="number" min={0} className="input" value={f.budget} onChange={set('budget')} />
          <p className="hint">用於計算 SROI。</p>
          <E k="budget" />
        </div>
        <div>
          <label className="label" htmlFor="city">活動縣市 *</label>
          <select id="city" className="input" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value, district: '' })}>
            <option value="">請選擇縣市</option>
            {TW_CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <E k="city" />
        </div>
        <div>
          <label className="label" htmlFor="district">活動地區 *</label>
          <select id="district" className="input" value={f.district} onChange={set('district')} disabled={!f.city}>
            <option value="">{f.city ? '請選擇鄉鎮市區' : '請先選擇縣市'}</option>
            {districtsOf(f.city).map((d) => <option key={d}>{d}</option>)}
          </select>
          <E k="district" />
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor="desc">活動內容</label>
          <textarea id="desc" className="input min-h-[180px] resize-y py-3 leading-relaxed" maxLength={2000} value={f.description} onChange={set('description')} />
          <p className="hint text-right">{f.description.length} / 2000</p>
          <E k="description" />
        </div>

        <div className="md:col-span-2">
          <div className="label">團報期間 *</div>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="團報開始日期" type="date" className="input w-auto" value={f.group_start} onChange={set('group_start')} />
            <span className="text-ink-mute">～</span>
            <input aria-label="團報結束日期" type="date" className="input w-auto" value={f.group_end} min={f.group_start || undefined} onChange={set('group_end')} />
          </div>
          <p className="hint">前台只在團報期間內顯示這個活動。</p>
          <E k="group_start" /><E k="group_end" />
        </div>
        <div className="md:col-span-2">
          <div className="label">活動狀態 *</div>
          <div className="flex gap-2" role="radiogroup" aria-label="活動狀態">
            {([[true, '啟用'], [false, '停用']] as const).map(([v, l]) => (
              <button key={l} type="button" role="radio" aria-checked={active === v} onClick={() => setActive(v)}
                className={cn('min-h-[44px] rounded-xl border px-6 font-bold', active === v ? (v ? 'border-forest bg-forest text-white' : 'border-red-600 bg-red-600 text-white') : 'border-line bg-white text-ink-soft')}>{l}</button>
            ))}
          </div>
          <p className="hint">停用時前台不會顯示這個活動。</p>
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor="shuttle">接駁地點</label>
          <input id="shuttle" className="input" value={f.shuttle} onChange={set('shuttle')} maxLength={200} placeholder="例如 台北車站東三門 07:00 集合" />
          <E k="shuttle" />
        </div>
        <div className="md:col-span-2">
          <label className="label" htmlFor="notes">團報須知</label>
          <textarea id="notes" className="input min-h-[150px] resize-y py-3 leading-relaxed" maxLength={4000} value={f.notes} onChange={set('notes')} />
          <p className="hint text-right">{f.notes.length} / 4000</p>
          <E k="notes" />
        </div>
        <div className="md:col-span-2">
          <div className="label">活動服尺寸</div>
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
                <button type="button" aria-label={`移除 ${s}`} className="rounded-full p-1 hover:bg-white" onClick={() => setSizes(sizes.filter((x) => x !== s))} disabled={sizes.length <= 1}><X className="h-3.5 w-3.5" /></button></span>
            ))}
            <span className="inline-flex items-center gap-1">
              <input aria-label="新增尺寸" className="input min-h-[40px] w-28 py-1" placeholder="如 6L" value={newSize} maxLength={20}
                onChange={(e) => setNewSize(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSize(); } }} />
              <button type="button" className="btn-ghost btn-sm" onClick={addSize} disabled={!newSize.trim()}><Plus className="h-4 w-4" />新增尺寸</button>
            </span>
          </div>
          <p className="hint">目前順序：{sizes.join('、')}（共 {sizes.length} 種）。可增減，拖曳或按 ‹ › 調整順序；團報名單的尺寸選單依此順序排列，並在最後加上「{NO_SHIRT}」。</p>
          <E k="sizes" />
          <div className="mt-4 flex flex-wrap items-start gap-3">
            <label className="btn-outline btn-sm cursor-pointer"><ImagePlus className="h-4 w-4" />{hasImage ? '更換尺寸參考圖片' : '上傳活動服尺寸參考圖片'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ''; }} /></label>
            {hasImage && <button type="button" className="btn-ghost btn-sm text-red-700" onClick={() => setImage('remove')}><X className="h-4 w-4" />移除圖片</button>}
            <span className="hint mt-2">JPG、PNG 或 WebP，2 MB 以內</span>
          </div>
          {hasImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="活動服尺寸參考圖" className="mt-3 max-h-[260px] rounded-xl border border-line object-contain"
              src={image && image !== 'remove' ? image : `/api/v1/region-events/${id}/size-image?v=${Date.now() % 100000}`} />
          )}
          <E k="size_image" />
        </div>
      </section>

      <section className="card p-6 sm:p-8">
        <h2 className="mb-3 flex items-center gap-2 text-[19px]">問卷模板 {tplLocked && <Lock className="h-4 w-4 text-ink-mute" />}</h2>
        <TypeTemplateInfo type={f.type}
          locked={tplLocked ? `已有 ${responses} 份填答，沿用建立時的問卷「${templates.find((t) => t.id === f.template_id)?.name ?? f.template_id}」，題目不會再變動。`
            : mode === 'edit' && initial && f.type === initial.type ? `沿用建立時的問卷「${templates.find((t) => t.id === f.template_id)?.name ?? f.template_id}」。改變活動類型會改用新類型的問卷。` : undefined} />
        <E k="template_id" />
      </section>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 p-4 shadow-lg backdrop-blur">
        <span className={cn('text-[15px] font-bold', msg ? 'text-red-700' : 'text-ink-mute')}>{msg || (mode === 'create' ? '新增後會自動產生 T0～T3 四份問卷連結' : '修改會記錄在稽核紀錄')}</span>
        <div className="flex gap-2">
          <Link href={mode === 'edit' ? `/admin/region-events/${id}` : '/admin/region-events'} className="btn-outline btn-sm"><ArrowLeft className="h-4 w-4" />取消</Link>
          <button className="btn-primary btn-sm" disabled={busy}><Save className="h-4 w-4" />{busy ? '儲存中…' : mode === 'create' ? '新增活動' : '儲存修改'}</button>
        </div>
      </div>
    </form>
  );
}
