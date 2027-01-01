'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Braces, Eye, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { api } from '@/lib/client';
import { QUESTION_TYPE_LABEL, type Question, type QuestionType } from '@/lib/types';
import { DIMENSIONS } from '@/lib/default-template';
import { cn, fmtDateTime } from '@/lib/util';

export function SetEditor({ id, title, chips, description, initial, prefix, updatedAt }: {
  id: string; title: string; chips: string[]; description: string; initial: Question[]; prefix: string; updatedAt: string;
}) {
  const router = useRouter();
  const [list, setList] = useState<Question[]>(initial);
  const [desc, setDesc] = useState(description);
  const [json, setJson] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; fields?: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const update = (i: number, patch: Partial<Question>) => setList(list.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const n = [...list]; [n[i], n[j]] = [n[j], n[i]]; setList(n);
  };

  async function save() {
    let qs = list;
    if (json !== null) {
      try { qs = JSON.parse(json); setList(qs); } catch { return setMsg({ ok: false, text: 'JSON 格式錯誤，請檢查後再儲存' }); }
    }
    setBusy(true);
    const r = await api(`/api/v1/admin/question-sets/${id}`, 'PUT', { description: desc, questions: qs });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error.message, fields: r.error.fields ? Object.values(r.error.fields) : undefined });
    setMsg({ ok: true, text: '已儲存。之後新建立的活動會套用這個版本；已建立的活動題目不變。' });
    router.refresh();
  }
  async function reset() {
    if (!window.confirm('確定要把這份模板還原成預設版本嗎？目前的修改會被覆蓋。')) return;
    setBusy(true);
    const r = await api<unknown>(`/api/v1/admin/question-sets/${id}`, 'POST', {});
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error.message });
    setMsg({ ok: true, text: '已還原成預設版本。' });
    router.refresh();
    window.location.reload();
  }

  return (
    <div>
      <Link href="/admin/templates" className="btn-ghost btn-sm mb-4"><ArrowLeft className="h-4 w-4" />回到問卷模板管理</Link>
      <div className="card mb-6 p-5">
        <div className="mb-2 flex flex-wrap gap-2">{chips.map((c) => <span key={c} className="rounded-full bg-sprout-50 px-3 py-1 text-[14px] font-bold text-forest">{c}</span>)}</div>
        <h1 className="text-[24px]">{title}</h1>
        <label className="label mt-3" htmlFor="qs-desc">說明（選填）</label>
        <input id="qs-desc" className="input" maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="例如：2027 年版，新增蔬食餐次題" />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-ink-mute">共 {list.length} 題。量表題選擇「影響力向度」後會計入 SROI 與前後測比較。</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] text-ink-mute">最後修改：{fmtDateTime(updatedAt)}</span>
          <button className="btn-outline btn-sm" onClick={reset} disabled={busy}><RotateCcw className="h-4 w-4" />還原預設</button>
          <button className="btn-outline btn-sm" onClick={() => {
            if (json === null) setJson(JSON.stringify(list, null, 2));
            else { try { setList(JSON.parse(json)); setJson(null); } catch { setMsg({ ok: false, text: 'JSON 格式錯誤' }); } }
          }}>{json === null ? <Braces className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{json === null ? 'JSON' : '視覺化編輯'}</button>
          <button className="btn-primary btn-sm" onClick={save} disabled={busy}><Save className="h-4 w-4" />{busy ? '儲存中…' : '儲存模板'}</button>
        </div>
      </div>
      {msg && (
        <div className={cn('mb-4 rounded-xl px-4 py-3 font-bold', msg.ok ? 'bg-sprout-50 text-sprout-700' : 'bg-red-50 text-red-700')}>
          {msg.text}
          {msg.fields && <ul className="mt-1 list-disc pl-5 text-[14px] font-normal">{msg.fields.map((f) => <li key={f}>{f}</li>)}</ul>}
        </div>
      )}

      {json !== null ? (
        <textarea className="input min-h-[600px] py-3 font-mono text-[14px]" value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} />
      ) : (
        <div className="space-y-3">
          {list.map((q, i) => (
            <div key={i} className="card p-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[auto_minmax(0,1fr)_150px_160px_auto]">
                <div className="flex items-center gap-1 sm:col-span-2 xl:col-span-1 xl:flex-col">
                  <span className="text-[14px] font-black text-sprout">Q{i + 1}</span>
                  <button className="rounded p-1 hover:bg-canvas" onClick={() => move(i, -1)} aria-label="上移"><ArrowUp className="h-4 w-4" /></button>
                  <button className="rounded p-1 hover:bg-canvas" onClick={() => move(i, 1)} aria-label="下移"><ArrowDown className="h-4 w-4" /></button>
                </div>
                <div className="sm:col-span-2 xl:col-span-1">
                  <textarea rows={2} className="input min-h-[44px] resize-y py-2 leading-snug" value={q.label} onChange={(e) => update(i, { label: e.target.value })} aria-label="題目文字" />
                  <div className="mt-1 font-mono text-[13px] text-ink-mute">代碼：<input className="w-52 rounded border border-line px-1" value={q.id} onChange={(e) => update(i, { id: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} aria-label="題目代碼" /></div>
                </div>
                <select className="input min-h-[44px]" value={q.type} aria-label="題型" onChange={(e) => {
                  const type = e.target.value as QuestionType;
                  update(i, { type, options: type === 'single' || type === 'multi' ? (q.options?.length ? q.options : ['選項一', '選項二']) : undefined, dimension: type === 'scale' ? q.dimension : undefined });
                }}>
                  {(Object.keys(QUESTION_TYPE_LABEL) as QuestionType[]).map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABEL[t]}</option>)}
                </select>
                {q.type === 'scale' ? (
                  <select className="input min-h-[44px]" value={q.dimension ?? ''} onChange={(e) => update(i, { dimension: e.target.value || undefined })} aria-label="影響力向度">
                    <option value="">不計入向度</option>
                    {DIMENSIONS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                  </select>
                ) : q.type === 'number' ? (
                  <input className="input min-h-[44px]" placeholder="單位，例如 天" value={q.unit ?? ''} onChange={(e) => update(i, { unit: e.target.value })} aria-label="單位" />
                ) : <div />}
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-[14px]"><input type="checkbox" className="h-5 w-5 accent-forest" checked={!!q.required} onChange={(e) => update(i, { required: e.target.checked })} />必填</label>
                  <button className="rounded p-2 text-red-700 hover:bg-red-50" onClick={() => setList(list.filter((_, j) => j !== i))} aria-label="刪除題目"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              {(q.type === 'single' || q.type === 'multi') && (
                <div className="mt-3 xl:pl-10">
                  <label className="text-[14px] font-bold text-ink-soft">選項（每行一個）</label>
                  <textarea className="input min-h-[88px] py-2 text-[15px]" value={(q.options ?? []).join('\n')}
                    onChange={(e) => update(i, { options: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })} />
                </div>
              )}
            </div>
          ))}
          <button className="btn-outline w-full border-dashed" onClick={() => setList([...list, { id: `${prefix}_q${Date.now().toString(36).slice(-5)}`, type: 'scale', label: '新題目', required: true }])}>
            <Plus className="h-5 w-5" />新增題目
          </button>
        </div>
      )}
    </div>
  );
}
