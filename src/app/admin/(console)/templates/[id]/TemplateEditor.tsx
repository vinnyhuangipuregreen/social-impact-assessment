'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Braces, Eye, Plus, Save, Trash2 } from 'lucide-react';
import { api } from '@/lib/client';
import type { Question, QuestionType, Stage, Template, TemplateSchema } from '@/lib/types';
import { QUESTION_TYPE_LABEL, STAGES, STAGE_META } from '@/lib/types';
import { cn } from '@/lib/util';

type Group = 'common' | 'general' | 'cadre';
const GROUP_LABEL: Record<Group, string> = { common: '共同題（所有人）', general: '一般參加者差異題', cadre: '幹部差異題' };

export function TemplateEditor({ initial }: { initial: Template }) {
  const router = useRouter();
  const [meta, setMeta] = useState({ name: initial.name, year: initial.year, description: initial.description, active: initial.active });
  const [schema, setSchema] = useState<TemplateSchema>(initial.schema);
  const [stage, setStage] = useState<Stage>('T0');
  const [group, setGroup] = useState<Group>('common');
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const list = schema.stages[stage][group];
  const setList = (next: Question[]) => setSchema({ ...schema, stages: { ...schema.stages, [stage]: { ...schema.stages[stage], [group]: next } } });
  const update = (i: number, patch: Partial<Question>) => setList(list.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    setList(n);
  };
  const addQ = () => {
    const id = `${stage.toLowerCase()}_q${Date.now().toString(36).slice(-5)}`;
    setList([...list, { id, type: 'scale', label: '新題目', required: true }]);
  };

  async function save() {
    let s = schema;
    if (jsonMode) {
      try { s = JSON.parse(jsonText); setSchema(s); } catch { return setMsg({ tone: 'err', text: 'JSON 格式錯誤，請檢查後再儲存' }); }
    }
    setBusy(true);
    const r = await api(`/api/v1/admin/templates/${initial.id}`, 'PUT', { ...meta, schema: s });
    setBusy(false);
    if (!r.ok) return setMsg({ tone: 'err', text: r.error.fields ? Object.values(r.error.fields).join('；') : r.error.message });
    setMsg({ tone: 'ok', text: '已儲存。新建立的活動將套用此版本，進行中的活動不受影響。' });
    router.refresh();
  }

  return (
    <div>
      <Link href="/admin/templates" className="btn-ghost btn-sm mb-4"><ArrowLeft className="h-4 w-4" />回到模板庫</Link>
      <div className="card mb-6 grid gap-4 p-5 md:grid-cols-[2fr_1fr_auto]">
        <div><label className="label">模板名稱</label><input className="input" value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} /></div>
        <div><label className="label">年度</label><input type="number" className="input" value={meta.year} onChange={(e) => setMeta({ ...meta, year: Number(e.target.value) })} /></div>
        <label className="flex items-center gap-2 self-end pb-3"><input type="checkbox" className="h-6 w-6 accent-forest" checked={meta.active} onChange={(e) => setMeta({ ...meta, active: e.target.checked })} /><b>啟用</b></label>
        <div className="md:col-span-3"><label className="label">說明</label><input className="input" value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} /></div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {STAGES.map((s) => (
            <button key={s} onClick={() => setStage(s)} className={cn('btn-sm btn', stage === s ? 'bg-forest text-white' : 'bg-white text-ink ring-1 ring-line')}>{STAGE_META[s].label}</button>
          ))}
        </div>
        <div className="flex gap-2">
          <button className="btn-outline btn-sm" onClick={() => { if (!jsonMode) setJsonText(JSON.stringify(schema, null, 2)); else { try { setSchema(JSON.parse(jsonText)); } catch { return setMsg({ tone: 'err', text: 'JSON 格式錯誤' }); } } setJsonMode(!jsonMode); }}>
            {jsonMode ? <Eye className="h-4 w-4" /> : <Braces className="h-4 w-4" />}{jsonMode ? '視覺化編輯' : 'JSON Schema'}
          </button>
          <button className="btn-primary btn-sm" onClick={save} disabled={busy}><Save className="h-4 w-4" />{busy ? '儲存中…' : '儲存模板'}</button>
        </div>
      </div>
      {msg && <p className={cn('mb-4 rounded-xl px-4 py-3 font-bold', msg.tone === 'ok' ? 'bg-sprout-50 text-sprout-700' : 'bg-red-50 text-red-700')}>{msg.text}</p>}

      {jsonMode ? (
        <textarea className="input min-h-[600px] py-3 font-mono text-[14px]" value={jsonText} onChange={(e) => setJsonText(e.target.value)} spellCheck={false} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {(Object.keys(GROUP_LABEL) as Group[]).map((g) => (
              <button key={g} onClick={() => setGroup(g)} className={cn('rounded-full px-4 py-2 text-[15px] font-bold', group === g ? 'bg-sprout text-white' : 'bg-white text-ink-soft ring-1 ring-line')}>
                {GROUP_LABEL[g]}（{schema.stages[stage][g].length}）
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {list.map((q, i) => (
              <div key={q.id + i} className="card p-4">
                <div className="grid gap-3 md:grid-cols-[auto_1fr_160px_160px_auto]">
                  <div className="flex items-center gap-1 md:flex-col">
                    <span className="text-[14px] font-black text-sprout">Q{i + 1}</span>
                    <button className="rounded p-1 hover:bg-canvas" onClick={() => move(i, -1)} aria-label="上移"><ArrowUp className="h-4 w-4" /></button>
                    <button className="rounded p-1 hover:bg-canvas" onClick={() => move(i, 1)} aria-label="下移"><ArrowDown className="h-4 w-4" /></button>
                  </div>
                  <div>
                    <input className="input min-h-[44px]" value={q.label} onChange={(e) => update(i, { label: e.target.value })} aria-label="題目文字" />
                    <div className="mt-1 font-mono text-[13px] text-ink-mute">代碼：<input className="w-48 rounded border border-line px-1" value={q.id} onChange={(e) => update(i, { id: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} /></div>
                  </div>
                  <select className="input min-h-[44px]" value={q.type} onChange={(e) => {
                    const type = e.target.value as QuestionType;
                    update(i, { type, options: type === 'single' || type === 'multi' ? q.options?.length ? q.options : ['選項一', '選項二'] : undefined, dimension: type === 'scale' ? q.dimension : undefined });
                  }}>
                    {(Object.keys(QUESTION_TYPE_LABEL) as QuestionType[]).map((t) => <option key={t} value={t}>{QUESTION_TYPE_LABEL[t]}</option>)}
                  </select>
                  {q.type === 'scale' ? (
                    <select className="input min-h-[44px]" value={q.dimension ?? ''} onChange={(e) => update(i, { dimension: e.target.value || undefined })} title="影響力向度（計入 SROI）">
                      <option value="">不計入向度</option>
                      {schema.dimensions.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                    </select>
                  ) : q.type === 'number' ? (
                    <input className="input min-h-[44px]" placeholder="單位" value={q.unit ?? ''} onChange={(e) => update(i, { unit: e.target.value })} />
                  ) : <div />}
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1 text-[14px]"><input type="checkbox" className="h-5 w-5 accent-forest" checked={!!q.required} onChange={(e) => update(i, { required: e.target.checked })} />必填</label>
                    <button className="rounded p-2 text-red-700 hover:bg-red-50" onClick={() => setList(list.filter((_, j) => j !== i))} aria-label="刪除"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
                {(q.type === 'single' || q.type === 'multi') && (
                  <div className="mt-3 pl-0 md:pl-10">
                    <label className="text-[14px] font-bold text-ink-soft">選項（每行一個）</label>
                    <textarea className="input min-h-[88px] py-2 text-[15px]" value={(q.options ?? []).join('\n')}
                      onChange={(e) => update(i, { options: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })} />
                  </div>
                )}
              </div>
            ))}
            <button className="btn-outline w-full border-dashed" onClick={addQ}><Plus className="h-5 w-5" />新增題目到「{STAGE_META[stage].label}・{GROUP_LABEL[group]}」</button>
          </div>
        </>
      )}
    </div>
  );
}
