'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { api } from '@/lib/client';
import { EVENT_TYPES } from '@/lib/types';

export function EventForm({ templates, today }: { templates: { id: string; name: string; description: string }[]; today: string }) {
  const router = useRouter();
  const [f, setF] = useState({ name: '', type: EVENT_TYPES[0] as string, customType: '', event_date: '', expected_count: '', budget: '', location: '', template_id: templates[0]?.id ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErrors({}); setMsg('');
    const r = await api<{ id: string }>('/api/v1/branch/events', 'POST', {
      name: f.name, type: f.type === '其他' ? f.customType || '其他' : f.type, event_date: f.event_date,
      expected_count: Number(f.expected_count), budget: Number(f.budget || 0), location: f.location, template_id: f.template_id,
    });
    setBusy(false);
    if (!r.ok) { setErrors(r.error.fields ?? {}); setMsg(r.error.message); return; }
    router.push(`/branch/events/${r.data.id}?created=1`);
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
        <select id="type" className="input" value={f.type} onChange={set('type')}>
          {EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        {f.type === '其他' && <input className="input mt-2" placeholder="請輸入活動類型" value={f.customType} onChange={set('customType')} />}
      </div>
      <div>
        <label className="label" htmlFor="date">活動日期 *</label>
        <input id="date" type="date" className="input" min={today} value={f.event_date} onChange={set('event_date')} />
        <p className="hint">T1 於當天解鎖；T2、T3 於 90、180 天後自動解鎖並推播。</p>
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
      <div className="md:col-span-2">
        <label className="label" htmlFor="loc">活動地點</label>
        <input id="loc" className="input" value={f.location} onChange={set('location')} />
      </div>
      <div className="md:col-span-2">
        <span className="label">套用問卷模板 *</span>
        <div className="grid gap-3 sm:grid-cols-2">
          {templates.map((t) => (
            <label key={t.id} className={`cursor-pointer rounded-xl border-2 p-4 transition ${f.template_id === t.id ? 'border-sprout bg-sprout-50' : 'border-line bg-white hover:border-sprout/50'}`}>
              <input type="radio" name="tpl" className="sr-only" checked={f.template_id === t.id} onChange={() => setF({ ...f, template_id: t.id })} />
              <div className="font-bold">{t.name}</div>
              <div className="text-[15px] text-ink-mute">{t.description}</div>
            </label>
          ))}
        </div>
        <E k="template_id" />
      </div>
      {msg && <p className="err md:col-span-2" role="alert">{msg}</p>}
      <div className="md:col-span-2">
        <button className="btn-primary w-full sm:w-auto" disabled={busy}><Sparkles className="h-5 w-5" />{busy ? '產生中…' : '送出申請並一鍵產生 4 份問卷'}</button>
      </div>
    </form>
  );
}
