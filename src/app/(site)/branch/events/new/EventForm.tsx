'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Save, Sparkles } from 'lucide-react';
import { api } from '@/lib/client';
import { TypeTemplateInfo } from '@/components/TypeTemplateInfo';
import { TW_CITIES, districtsOf } from '@/lib/tw-geo';
import { STAGE_WINDOW } from '@/lib/timelock';
import { dayText } from '@/lib/lifecycle';

export interface BranchEventValue { name: string; type: string; event_date: string; expected_count: number; budget: number; city: string; district: string; description: string }

/** 分會申請新活動；mode=edit 時為修改自己分會的活動（已有填答時不可更換活動類型） */
export function EventForm({ today, types, mode = 'create', id, initial, responses = 0 }: {
  today: string; types: string[]; mode?: 'create' | 'edit'; id?: string; initial?: BranchEventValue; responses?: number;
}) {
  const router = useRouter();
  const [f, setF] = useState(initial
    ? { ...initial, expected_count: String(initial.expected_count), budget: initial.budget ? String(initial.budget) : '' }
    : { name: '', type: types[0] ?? '', event_date: '', expected_count: '', budget: '', city: '', district: '', description: '' });
  const edit = mode === 'edit';
  const typeLocked = edit && responses > 0;
  const typeOptions = initial && !types.includes(initial.type) ? [initial.type, ...types] : types;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErrors({}); setMsg('');
    const body = {
      name: f.name, type: f.type, event_date: f.event_date,
      expected_count: Number(f.expected_count), budget: Number(f.budget || 0), city: f.city, district: f.district, description: f.description,
    };
    const r = edit ? await api<{ changed: number }>(`/api/v1/branch/events/${id}`, 'PUT', body) : await api<{ id: string }>('/api/v1/branch/events', 'POST', body);
    setBusy(false);
    if (!r.ok) { setErrors(r.error.fields ?? {}); setMsg(r.error.message); return; }
    router.push(edit ? `/branch/events/${id}?saved=1` : `/branch/events/${(r.data as { id: string }).id}?created=1`);
    router.refresh();
  }

  const E = ({ k }: { k: string }) => (errors[k] ? <p className="err">{errors[k]}</p> : null);

  return (
    <form onSubmit={submit} className="card grid gap-5 p-6 sm:p-8 md:grid-cols-2" noValidate>
      <div className="md:col-span-2">
        <label className="label" htmlFor="name">活動名稱 *</label>
        <input id="name" className="input" value={f.name} onChange={set('name')} placeholder="例如：2027 綠色家園公益路跑" />
        <E k="name" />
      </div>
      <div>
        <label className="label" htmlFor="type">活動類型 *</label>
        <select id="type" className="input" value={f.type} onChange={set('type')} disabled={typeLocked}>
          {typeOptions.map((t) => <option key={t}>{t}</option>)}
        </select>
        {typeLocked && <p className="hint">已有 {responses} 份填答，活動類型與問卷題目已鎖定。</p>}
        <E k="type" />
      </div>
      <div>
        <label className="label" htmlFor="date">活動日期 *</label>
        <input id="date" type="date" className="input" min={edit ? undefined : today} value={f.event_date} onChange={set('event_date')} />
        <p className="hint">T1 於{dayText(STAGE_WINDOW.T1.from ?? 0)}解鎖；T2、T3 於活動後第 {STAGE_WINDOW.T2.from}、{STAGE_WINDOW.T3.from} 天自動解鎖並推播。</p>
        <E k="event_date" />
      </div>
      <div>
        <label className="label" htmlFor="cnt">預估參加人數 *</label>
        <input id="cnt" type="number" inputMode="numeric" min={1} className="input" value={f.expected_count} onChange={set('expected_count')} />
        <E k="expected_count" />
      </div>
      <div>
        <label className="label" htmlFor="budget">活動投入資源（NT$）</label>
        <input id="budget" type="number" inputMode="numeric" min={0} className="input" value={f.budget} onChange={set('budget')} placeholder="含經費、物資與志工時數折算" />
        <p className="hint">用於計算 SROI；未填則以每人預設投入估算。</p>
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
        <textarea id="desc" className="input min-h-[180px] resize-y py-3 leading-relaxed" maxLength={2000} value={f.description} onChange={set('description')}
          placeholder="請描述活動目的、流程、對象與預期成果，例如：帶領社區民眾於河濱公園彩虹橋一帶淨灘，並分享減塑生活技巧。" />
        <p className="hint flex justify-between"><span>可填寫詳細地點、流程與合作單位。</span><span>{f.description.length} / 2000</span></p>
        <E k="description" />
      </div>
      <div className="md:col-span-2">
        <span className="label">套用問卷模板</span>
        <TypeTemplateInfo type={f.type} locked={typeLocked ? `已有 ${responses} 份填答，沿用建立時的問卷，題目不會再變動。` : edit && initial && f.type === initial.type ? '沿用建立時的問卷。改變活動類型會改用新類型的問卷。' : undefined} />
      </div>
      {msg && <p className="err md:col-span-2" role="alert">{msg}</p>}
      <div className="flex flex-wrap gap-2 md:col-span-2">
        {edit ? <>
          <Link href={`/branch/events/${id}`} className="btn-outline"><ArrowLeft className="h-5 w-5" />取消</Link>
          <button className="btn-primary" disabled={busy}><Save className="h-5 w-5" />{busy ? '儲存中…' : '儲存修改'}</button>
        </> : <button className="btn-primary w-full sm:w-auto" disabled={busy}><Sparkles className="h-5 w-5" />{busy ? '產生中…' : '送出申請並一鍵產生 4 份問卷'}</button>}
      </div>
    </form>
  );
}
