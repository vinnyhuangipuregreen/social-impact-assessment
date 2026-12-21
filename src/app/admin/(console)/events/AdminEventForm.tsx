'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Lock, Save } from 'lucide-react';
import { api } from '@/lib/client';
import { EVENT_TYPES } from '@/lib/types';
import { TW_CITIES, districtsOf } from '@/lib/tw-geo';
import { STAGE_WINDOW } from '@/lib/timelock';
import { dayText } from '@/lib/lifecycle';
import { cn } from '@/lib/util';

interface BranchOpt { id: string; code: string; name: string; region: string }
interface TplOpt { id: string; name: string; description: string; active: boolean }
export interface EventFormValue {
  branch_id: string; name: string; type: string; event_date: string; expected_count: number; budget: number;
  city: string; district: string; description: string; template_id: string;
}

export function AdminEventForm({ mode, id, initial, branches, templates, responses = 0 }: {
  mode: 'create' | 'edit'; id?: string; initial?: EventFormValue; branches: BranchOpt[]; templates: TplOpt[]; responses?: number;
}) {
  const router = useRouter();
  const known = (EVENT_TYPES as readonly string[]).includes(initial?.type ?? '');
  const initBranch = branches.find((b) => b.id === initial?.branch_id);
  const [region, setRegion] = useState(initBranch?.region ?? '');
  const [f, setF] = useState({
    branch_id: initial?.branch_id ?? '', name: initial?.name ?? '',
    type: initial ? (known ? initial.type : '其他') : (EVENT_TYPES[0] as string), customType: initial && !known ? initial.type : '',
    event_date: initial?.event_date ?? '', expected_count: initial ? String(initial.expected_count) : '', budget: initial ? String(initial.budget) : '',
    city: initial?.city ?? '', district: initial?.district ?? '', description: initial?.description ?? '',
    template_id: initial?.template_id ?? templates.find((t) => t.active)?.id ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const regions = useMemo(() => Array.from(new Set(branches.map((b) => b.region))), [branches]);
  const regionBranches = branches.filter((b) => b.region === region);
  const tplLocked = mode === 'edit' && responses > 0;
  const dateChanged = mode === 'edit' && initial && f.event_date !== initial.event_date;
  const tplChoices = templates.filter((t) => t.active || t.id === f.template_id);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErrors({}); setMsg('');
    const body = {
      branch_id: f.branch_id, name: f.name, type: f.type === '其他' ? f.customType || '其他' : f.type, event_date: f.event_date,
      expected_count: Number(f.expected_count), budget: Number(f.budget || 0), city: f.city, district: f.district,
      description: f.description, template_id: f.template_id,
    };
    const r = mode === 'create'
      ? await api<{ id: string }>('/api/v1/admin/events', 'POST', body)
      : await api<{ changed: number; rescheduled: number }>(`/api/v1/admin/events/${id}`, 'PUT', body);
    setBusy(false);
    if (!r.ok) { setErrors(r.error.fields ?? {}); setMsg(r.error.message); return; }
    const target = mode === 'create' ? (r.data as { id: string }).id : id;
    router.push(`/admin/events/${target}?${mode === 'create' ? 'created' : 'saved'}=1`);
    router.refresh();
  }

  const E = ({ k }: { k: string }) => (errors[k] ? <p className="err">{errors[k]}</p> : null);

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <section className="card grid gap-5 p-6 sm:p-8 md:grid-cols-2">
        <h2 className="text-[19px] md:col-span-2">主辦分會</h2>
        <div>
          <label className="label" htmlFor="region">督導區 *</label>
          <select id="region" className="input" value={region} onChange={(e) => { setRegion(e.target.value); setF({ ...f, branch_id: '' }); }}>
            <option value="">請選擇督導區</option>
            {regions.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="branch">分會 *</label>
          <select id="branch" className="input" value={f.branch_id} onChange={set('branch_id')} disabled={!region}>
            <option value="">{region ? '請選擇分會' : '請先選擇督導區'}</option>
            {regionBranches.map((b) => <option key={b.id} value={b.id}>{b.code} {b.name}</option>)}
          </select>
          <E k="branch_id" />
        </div>
      </section>

      <section className="card grid gap-5 p-6 sm:p-8 md:grid-cols-2">
        <h2 className="text-[19px] md:col-span-2">活動資訊</h2>
        <div className="md:col-span-2">
          <label className="label" htmlFor="name">活動名稱 *</label>
          <input id="name" className="input" value={f.name} onChange={set('name')} maxLength={60} />
          <E k="name" />
        </div>
        <div>
          <label className="label" htmlFor="type">活動類型 *</label>
          <select id="type" className="input" value={f.type} onChange={set('type')}>
            {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
          {f.type === '其他' && <input className="input mt-2" placeholder="請輸入活動類型" value={f.customType} onChange={set('customType')} />}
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
      </section>

      <section className="card p-6 sm:p-8">
        <h2 className="mb-1 flex items-center gap-2 text-[19px]">問卷模板 {tplLocked && <Lock className="h-4 w-4 text-ink-mute" />}</h2>
        {tplLocked && <p className="mb-3 text-[15px] text-ink-mute">已有 {responses} 份填答，模板已鎖定，避免題目與已填答案對不上。</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {tplChoices.map((t) => (
            <label key={t.id} className={cn('flex cursor-pointer gap-3 rounded-xl border-2 p-4 transition',
              f.template_id === t.id ? 'border-sprout bg-sprout-50' : 'border-line', tplLocked && f.template_id !== t.id && 'cursor-not-allowed opacity-40')}>
              <input type="radio" name="tpl" className="mt-1 h-5 w-5 accent-[#0B5D27]" checked={f.template_id === t.id} disabled={tplLocked}
                onChange={() => setF({ ...f, template_id: t.id })} />
              <span><b className="text-[17px]">{t.name}</b>{!t.active && <span className="ml-2 text-[13px] text-ink-mute">（已停用）</span>}
                <span className="block text-[14px] text-ink-mute">{t.description}</span></span>
            </label>
          ))}
        </div>
        <E k="template_id" />
      </section>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/95 p-4 shadow-lg backdrop-blur">
        <span className={cn('text-[15px] font-bold', msg ? 'text-red-700' : 'text-ink-mute')}>{msg || (mode === 'create' ? '新增後會自動產生 T0～T3 四份問卷連結' : '修改會記錄在稽核紀錄')}</span>
        <div className="flex gap-2">
          <Link href={mode === 'edit' ? `/admin/events/${id}` : '/admin/events'} className="btn-outline btn-sm"><ArrowLeft className="h-4 w-4" />取消</Link>
          <button className="btn-primary btn-sm" disabled={busy}><Save className="h-4 w-4" />{busy ? '儲存中…' : mode === 'create' ? '新增活動' : '儲存修改'}</button>
        </div>
      </div>
    </form>
  );
}
