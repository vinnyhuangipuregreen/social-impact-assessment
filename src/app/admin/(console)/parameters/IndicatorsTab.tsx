'use client';
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Plus } from 'lucide-react';
import { cn, fmtMoney, fmtNum } from '@/lib/util';
import { METHOD_LABEL, RATE_FIELDS, TREATMENT_LABEL, type SroiConfig, type SroiIndicator, type SroiMethod, type SroiTreatment } from '@/lib/sroi-config';
import { enabledFor, kFactor, resolveQuestion } from '@/lib/sroi-engine';
import type { TemplateLite } from './SroiSettings';
import { Chip, FieldErr, NullableNum, TREAT_TONE } from './shared';

const GROUPS: { title: string; desc: string; match: (i: SroiIndicator) => boolean }[] = [
  { title: '計價成果（SROI 分子）', desc: '單價 × K × 淨數量；四項折減率任一留白即顯示「待補」並排除，0% 為合法值。', match: (i) => i.treatment === 'value' },
  { title: '只看分數、只計數量與環境帳', desc: '不乘單價、折減率或效益年限，不計入 SROI。', match: (i) => ['score', 'count', 'env'].includes(i.treatment) },
  { title: '系統指標', desc: '效益年限、參考比例與投入成本，由系統固定計算。', match: (i) => ['cost', 'control', 'reference', 'none'].includes(i.treatment) },
];

const blank = (): SroiIndicator => ({
  id: '', name: '', method: 'score', treatment: 'value', unit: '淨人數／年', description: '', price: null, proxy: '', sourceOrg: '', sourceUrl: '', rateSource: '',
  deadweight: null, attribution: null, displacement: null, dropoff: null, rateStatus: 'provisional', active: true,
});

export function IndicatorsTab({ cfg, setCfg, errors, templates }: { cfg: SroiConfig; setCfg: (c: SroiConfig) => void; errors: Record<string, string>; templates: TemplateLite[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<SroiIndicator | null>(null);
  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of templates) {
      const en = enabledFor(cfg, t.event_type);
      for (const q of t.questions) for (const r of resolveQuestion(cfg, t.id, q, en).rules) m.set(r, (m.get(r) ?? 0) + 1);
    }
    return m;
  }, [cfg, templates]);
  const upd = (id: string, patch: Partial<SroiIndicator>) => setCfg({ ...cfg, indicators: cfg.indicators.map((i) => (i.id === id ? { ...i, ...patch } : i)) });

  return (
    <div className="space-y-6">
      {GROUPS.map((g) => (
        <section key={g.title} className="card p-5">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div><h2 className="text-[19px]">{g.title}</h2><p className="text-[14px] text-ink-mute">{g.desc}</p></div>
            {g.title.startsWith('計價') && !adding && <button className="btn-outline btn-sm" onClick={() => setAdding(blank())}><Plus className="h-4 w-4" />新增成果指標</button>}
          </div>
          {g.title.startsWith('計價') && adding && (
            <div className="mb-4 rounded-2xl border-2 border-dashed border-sprout p-4">
              <h3 className="mb-3 text-[17px]">新增成果指標</h3>
              <IndicatorForm ind={adding} onChange={(p) => setAdding({ ...adding, ...p })} errors={{}} isNew />
              <div className="mt-3 flex gap-2">
                <button className="btn-primary btn-sm" disabled={!/^[A-Z][A-Z0-9_]{0,11}$/.test(adding.id) || cfg.indicators.some((i) => i.id === adding.id) || !adding.name.trim()}
                  onClick={() => { setCfg({ ...cfg, indicators: [...cfg.indicators, adding] }); setOpen(adding.id); setAdding(null); }}>加入清單</button>
                <button className="btn-ghost btn-sm" onClick={() => setAdding(null)}>取消</button>
                {adding.id && cfg.indicators.some((i) => i.id === adding.id) && <span className="text-[14px] font-bold text-red-700">編號已存在</span>}
              </div>
              <p className="hint mt-2">新增後預設不勾選任何活動類型，請到「活動類型」勾選，並到「題目對應」把題目連結到此指標。</p>
            </div>
          )}
          <div className="space-y-2">
            {cfg.indicators.filter(g.match).map((i) => {
              const k = kFactor(i);
              const isOpen = open === i.id;
              const hasErr = Object.keys(errors).some((x) => x.startsWith(`ind.${i.id}.`));
              return (
                <div key={i.id} className={cn('rounded-2xl border', hasErr ? 'border-red-300' : 'border-line', !i.active && 'opacity-60')}>
                  <button className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left" onClick={() => setOpen(isOpen ? null : i.id)} aria-expanded={isOpen}>
                    <span className="w-[64px] font-mono text-[15px] font-bold">{i.id}</span>
                    <span className="min-w-[160px] flex-1 font-bold">{i.name}{!i.active && '（停用）'}</span>
                    <Chip tone={TREAT_TONE[i.treatment]}>{TREATMENT_LABEL[i.treatment]}</Chip>
                    <span className="text-[13px] text-ink-mute">{METHOD_LABEL[i.method]}・{i.unit}</span>
                    {i.treatment === 'value' && <>
                      <span className="text-[14px] tabular-nums">單價 <b>{i.price ? fmtMoney(i.price) : '待補'}</b></span>
                      <span className="text-[14px] tabular-nums">K <b>{k === null ? '待補' : k.toFixed(4)}</b></span>
                      <span className="text-[14px] tabular-nums">衰減 <b>{i.dropoff === null ? '待補' : `${fmtNum(i.dropoff, 1)}%`}</b></span>
                      <Chip tone={i.rateStatus === 'final' ? 'bg-sprout-50 text-forest border-sprout/30' : 'bg-gold-50 text-[#7a5d0f] border-gold-100'}>{i.rateStatus === 'final' ? '已定案' : '暫定'}</Chip>
                    </>}
                    <span className="text-[13px] text-ink-mute">{usage.get(i.id) ?? 0} 題連結</span>
                    {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                  {isOpen && (
                    <div className="border-t border-line px-4 py-4">
                      <IndicatorForm ind={i} onChange={(p) => upd(i.id, p)} errors={Object.fromEntries(Object.entries(errors).filter(([x]) => x.startsWith(`ind.${i.id}.`)).map(([x, v]) => [x.split('.').pop()!, v]))} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function IndicatorForm({ ind, onChange, errors, isNew }: { ind: SroiIndicator; onChange: (p: Partial<SroiIndicator>) => void; errors: Record<string, string>; isNew?: boolean }) {
  const valued = ind.treatment === 'value';
  const sys = !!ind.system;
  const methods: SroiMethod[] = valued ? ['score', 'hours'] : ['mean', 'days', 'threshold', 'rise', 'manual'];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div><label className="label">唯一編號</label>
          <input className="input min-h-[42px] font-mono" value={ind.id} disabled={!isNew} onChange={(e) => onChange({ id: e.target.value.toUpperCase() })} placeholder="例如 A6" /><FieldErr msg={errors.id} /></div>
        <div><label className="label">成果名稱</label><input className="input min-h-[42px]" value={ind.name} onChange={(e) => onChange({ name: e.target.value })} /><FieldErr msg={errors.name} /></div>
        {!sys && <div><label className="label">處理方式</label>
          <select className="input min-h-[42px]" value={ind.treatment} disabled={!isNew} onChange={(e) => {
            const t = e.target.value as SroiTreatment;
            onChange({ treatment: t, method: t === 'value' ? 'score' : t === 'score' ? 'mean' : 'manual' });
          }}>
            {(['value', 'score', 'count', 'env'] as SroiTreatment[]).map((t) => <option key={t} value={t}>{TREATMENT_LABEL[t]}</option>)}
          </select></div>}
        {!sys && <div><label className="label">運算方式</label>
          <select className="input min-h-[42px]" value={ind.method} onChange={(e) => onChange({ method: e.target.value as SroiMethod })}>
            {methods.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
          </select><FieldErr msg={errors.method} /></div>}
        <div><label className="label">輸出單位</label><input className="input min-h-[42px]" value={ind.unit} onChange={(e) => onChange({ unit: e.target.value })} /><FieldErr msg={errors.unit} /></div>
        {!sys && <div className="flex items-end pb-2"><label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={ind.active} onChange={(e) => onChange({ active: e.target.checked })} />啟用（使用過的參數只能停用，不能刪除）</label></div>}
      </div>
      <div><label className="label">每人處理與彙總方式</label>
        <textarea className="input min-h-[64px] py-2" value={ind.description} onChange={(e) => onChange({ description: e.target.value })} /></div>
      {valued && (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div><label className="label">初始單價（元）</label><NullableNum value={ind.price} onChange={(v) => onChange({ price: v })} step={1} /><FieldErr msg={errors.price} /></div>
            <div className="xl:col-span-3"><label className="label">代理變數／憑據</label><input className="input min-h-[42px]" value={ind.proxy} onChange={(e) => onChange({ proxy: e.target.value })} /><FieldErr msg={errors.proxy} /></div>
            <div><label className="label">單價出處（機構）</label><input className="input min-h-[42px]" value={ind.sourceOrg} onChange={(e) => onChange({ sourceOrg: e.target.value })} placeholder="政府統計、官方牌價或期刊" /><FieldErr msg={errors.sourceOrg} /></div>
            <div className="xl:col-span-3"><label className="label">原始出處網址</label>
              <div className="flex items-center gap-2"><input className="input min-h-[42px]" value={ind.sourceUrl} onChange={(e) => onChange({ sourceUrl: e.target.value })} placeholder="https://（由總部提供）" />
                {/^https?:\/\//.test(ind.sourceUrl) && <a href={ind.sourceUrl} target="_blank" rel="noreferrer" className="btn-ghost btn-sm" aria-label="開啟出處"><ExternalLink className="h-4 w-4" /></a>}</div>
              {!ind.sourceUrl && <p className="hint mt-1">尚未提供原始連結。</p>}</div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            {RATE_FIELDS.map((r) => (
              <div key={r.key}><label className="label">{r.label}（%）</label>
                <NullableNum value={ind[r.key]} onChange={(v) => onChange({ [r.key]: v } as Partial<SroiIndicator>)} /><FieldErr msg={errors[r.key]} /></div>
            ))}
            <div><label className="label">折減率狀態</label>
              <select className="input min-h-[42px]" value={ind.rateStatus} onChange={(e) => onChange({ rateStatus: e.target.value as SroiIndicator['rateStatus'] })}>
                <option value="provisional">暫定（SROI 僅總部可見）</option><option value="final">已定案</option>
              </select></div>
          </div>
          <div><label className="label">折減率出處或假設說明</label><input className="input min-h-[42px]" value={ind.rateSource} onChange={(e) => onChange({ rateSource: e.target.value })} /></div>
          <p className="hint">K＝(1−無謂損失)×(1−歸因於他人)×(1−替代效果)＝{kFactor(ind) === null ? '待補' : kFactor(ind)!.toFixed(4)}；第 t 年再乘 (1−年衰減)^(t−1)。留白＝待補（不當成 0%）。</p>
        </>
      )}
    </div>
  );
}
