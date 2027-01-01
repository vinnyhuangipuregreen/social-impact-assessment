'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Lock, Save, Settings2 } from 'lucide-react';
import { api } from '@/lib/client';
import { TW_CITIES, districtsOf } from '@/lib/tw-geo';
import { STAGE_WINDOW } from '@/lib/timelock';
import { dayText } from '@/lib/lifecycle';
import { cn } from '@/lib/util';
import { NO_SHIRT } from '@/lib/group';
import { buildAccount } from '@/lib/group-fee';
import { TypeTemplateInfo } from '@/components/TypeTemplateInfo';

interface TplOpt { id: string; name: string; description: string; active: boolean }
export interface RegionEventFormValue {
  name: string; type: string; event_date: string; expected_count: number; budget: number;
  city: string; district: string; description: string; template_id: string;
  group_start: string; group_end: string; group_active: boolean; shuttle: string; notes: string; need_fee: boolean; need_shirt: boolean;
}
/** 各活動類型的活動服尺寸設定（「參數設定」→「活動服尺寸」） */
/** 各活動類型的功德金設定（「參數設定」→「功德金」；未設定為 null） */
export interface TypeFeeOpt { key: string; label: string; fee: { format: string; unit: number } | null }
export interface TypeSizeOpt { key: string; label: string; sizes: string[]; has_image: boolean; configured: boolean; updated_at: string }

/** 後台新增／修改督導區活動：活動資訊＋團報期間、活動狀態、接駁地點、團報須知、活動服尺寸與參考圖 */
export function RegionEventForm({ mode, id, initial, types, typeSizes, typeFees, templates, responses = 0 }: {
  mode: 'create' | 'edit'; id?: string; initial?: RegionEventFormValue; templates: TplOpt[]; responses?: number;
  /** 活動類型（後台「參數設定」維護，依設定順序） */
  types: string[];
  typeSizes: TypeSizeOpt[];
  typeFees: TypeFeeOpt[];
}) {
  const router = useRouter();
  const known = types.includes(initial?.type ?? '');
  const [f, setF] = useState({
    name: initial?.name ?? '',
    type: initial?.type ?? (types[0] ?? ''),
    event_date: initial?.event_date ?? '', expected_count: initial ? String(initial.expected_count) : '', budget: initial ? String(initial.budget) : '',
    city: initial?.city ?? '', district: initial?.district ?? '', description: initial?.description ?? '',
    template_id: initial?.template_id ?? templates.find((t) => t.active)?.id ?? '',
    group_start: initial?.group_start ?? '', group_end: initial?.group_end ?? '', shuttle: initial?.shuttle ?? '', notes: initial?.notes ?? '',
  });
  const [active, setActive] = useState(initial?.group_active ?? true);
  // 新增活動時兩個都要自己選（必填）
  const [needFee, setNeedFee] = useState<boolean | null>(initial ? initial.need_fee : null);
  const [needShirt, setNeedShirt] = useState<boolean | null>(initial ? initial.need_shirt : null);
  const tf = typeFees.find((t) => t.label === f.type);
  const ts = typeSizes.find((t) => t.label === f.type);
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
      group_start: f.group_start, group_end: f.group_end, group_active: active, shuttle: f.shuttle, notes: f.notes, need_fee: needFee, need_shirt: needShirt,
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
            {types.map((t) => <option key={t}>{t}</option>)}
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
          <label className="label" htmlFor="budget">活動投入資源（NT$） *</label>
          <input id="budget" type="number" min={1} required aria-required="true" className="input" value={f.budget} onChange={set('budget')} />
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
          <div className="label" id="need-fee-label">是否需要功德金 *</div>
          <div role="radiogroup" aria-labelledby="need-fee-label" aria-required="true" className="flex flex-wrap gap-6">
            {[{ v: true, t: '是' }, { v: false, t: '否' }].map((o) => (
              <label key={o.t} className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[16px] font-bold">
                <input type="radio" name="need_fee" className="h-5 w-5 accent-forest" checked={needFee === o.v} onChange={() => { setNeedFee(o.v); setErrors((x) => ({ ...x, need_fee: '' })); }} />{o.t}
              </label>
            ))}
          </div>
          {needFee === null ? null : needFee ? (tf?.fee ? (
            <div className="mt-3 rounded-xl border border-line bg-canvas p-4">
              <p className="text-[15px] text-ink-soft">依「參數設定」→「功德金」中「{f.type}」的設定：</p>
              <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                <div><dt className="text-[14px] text-ink-mute">匯款帳號格式</dt><dd className="font-mono font-bold text-forest">{tf.fee.format}</dd></div>
                <div><dt className="text-[14px] text-ink-mute">功德金（單筆）</dt><dd className="font-bold text-forest">NT$ {tf.fee.unit.toLocaleString('en-US')} 元／人</dd></div>
              </dl>
              {f.event_date && <p className="hint mt-2">範例（督導區 SZ070）：<span className="font-mono font-bold text-forest">{buildAccount(tf.fee.format, f.event_date, 'SZ070')}</span></p>}
              <Link href={`/admin/config?tab=fee&type=${tf.key}`} className="btn-ghost btn-sm mt-3 inline-flex"><Settings2 className="h-4 w-4" />修改功德金設定</Link>
            </div>
          ) : (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-gold/40 bg-amber-50 p-4 font-bold text-[#7A5A00]">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <p>請至「<Link href={`/admin/config?tab=fee${tf ? `&type=${tf.key}` : ''}`} className="underline">參數設定</Link>」的「功德金」完成「{f.type}」的功德金設定。</p>
            </div>
          )) : <p className="hint mt-1">前台團報不會顯示匯款資訊。</p>}
          <E k="need_fee" />
        </div>
        <div className="md:col-span-2">
          <div className="label" id="need-shirt-label">是否需要活動服 *</div>
          <div role="radiogroup" aria-labelledby="need-shirt-label" aria-required="true" className="flex flex-wrap gap-6">
            {[{ v: true, t: '是' }, { v: false, t: '否' }].map((o) => (
              <label key={o.t} className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[16px] font-bold">
                <input type="radio" name="need_shirt" className="h-5 w-5 accent-forest" checked={needShirt === o.v} onChange={() => { setNeedShirt(o.v); setErrors((x) => ({ ...x, need_shirt: '' })); }} />{o.t}
              </label>
            ))}
          </div>
          {needShirt === null ? null : needShirt ? (ts?.configured ? (
            <div className="mt-3 rounded-xl border border-line bg-canvas p-4">
              <p className="text-[15px] text-ink-soft">依「參數設定」→「活動服尺寸」中「{f.type}」的設定：</p>
              <div className="mt-2 flex flex-wrap gap-1.5">{ts.sizes.map((s) => <span key={s} className="badge bg-forest-50 text-forest">{s}</span>)}</div>
              <p className="hint mt-2">團報名單的尺寸選單依此順序排列，並在最後加上「{NO_SHIRT}」。</p>
              {ts.has_image
                // eslint-disable-next-line @next/next/no-img-element
                ? <img alt="活動服尺寸參考圖" className="mt-3 max-h-[260px] rounded-xl border border-line object-contain" src={`/api/v1/event-types/${ts.key}/size-image?v=${ts.updated_at.replace(/\D/g, '')}`} />
                : <p className="hint mt-2">此活動類型尚未上傳尺寸參考圖。</p>}
              <Link href={`/admin/config?tab=sizes&type=${ts.key}`} className="btn-ghost btn-sm mt-3 inline-flex"><Settings2 className="h-4 w-4" />修改活動服尺寸設定</Link>
            </div>
          ) : (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-gold/40 bg-amber-50 p-4 font-bold text-[#7A5A00]">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <p>請至「<Link href={`/admin/config?tab=sizes${ts ? `&type=${ts.key}` : ''}`} className="underline">參數設定</Link>」的「活動服尺寸」完成「{f.type}」的活動服尺寸設定。</p>
            </div>
          )) : <p className="hint mt-1">前台團報名單不會出現「活動服尺寸」欄位。</p>}
          <E k="need_shirt" />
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
