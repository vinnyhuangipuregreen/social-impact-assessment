'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Eye, RotateCcw, Save, X } from 'lucide-react';
import { api } from '@/lib/client';
import { cn, fmtDateTime, fmtMoney } from '@/lib/util';
import type { SroiConfig } from '@/lib/sroi-config';
import type { EngineQuestion } from '@/lib/sroi-engine';
import type { Role, Stage } from '@/lib/types';
import type { SroiAffected, SroiChange, SroiVersionRow } from '@/services/sroi';
import { IndicatorsTab } from './IndicatorsTab';
import { TypesTab } from './TypesTab';
import { MappingTab } from './MappingTab';
import { GlobalTab } from './GlobalTab';
import { HistoryTab } from './HistoryTab';

export interface TemplateLite { id: string; event_type: string; stage: Stage; role: Role; name: string; questions: EngineQuestion[] }
export interface TypeLite { key: string; label: string }

const TABS = [
  { key: 'mapping', label: '題目對應' }, { key: 'indicators', label: '成果指標與單價' }, { key: 'types', label: '活動類型' },
  { key: 'global', label: '全域係數與門檻' }, { key: 'history', label: '變更歷程' },
] as const;
type Tab = (typeof TABS)[number]['key'];

const ratio = (n: number | null) => (n === null ? '—' : n.toFixed(2));

export function SroiSettings({ version, versionAt, initial, versions, templates, types, initialTab }: {
  version: number; versionAt: string; initial: SroiConfig; versions: SroiVersionRow[]; templates: TemplateLite[]; types: TypeLite[]; initialTab?: string;
}) {
  const router = useRouter();
  const [cfg, setCfg] = useState<SroiConfig>(initial);
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.key === initialTab) ? (initialTab as Tab) : 'mapping');
  const [preview, setPreview] = useState<{ changes: SroiChange[]; affected: SroiAffected; errors: Record<string, string> } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = useMemo(() => JSON.stringify(cfg) !== JSON.stringify(initial), [cfg, initial]);

  async function doPreview() {
    setBusy(true); setMsg(null);
    const r = await api<{ changes: SroiChange[]; affected: SroiAffected; errors: Record<string, string> }>('/api/v1/admin/sroi/preview', 'POST', { config: cfg });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error.message });
    setErrors(r.data.errors);
    setPreview(r.data);
  }
  async function doSave() {
    if (!reason.trim()) return setMsg({ ok: false, text: '請填寫變更原因' });
    setBusy(true);
    const r = await api<{ saved: boolean; version: number; changes?: number; templates?: number; events?: number }>('/api/v1/admin/sroi', 'PUT', { config: cfg, reason });
    setBusy(false);
    if (!r.ok) { setErrors(r.error.fields ?? {}); return setMsg({ ok: false, text: r.error.message }); }
    setPreview(null); setReason('');
    setMsg({ ok: true, text: r.data.saved ? `已儲存為第 ${r.data.version} 版：${r.data.changes} 項變更、${r.data.templates} 份問卷模板、${r.data.events} 場活動已重算。` : '沒有變更。' });
    router.refresh();
  }

  const errCount = Object.keys(errors).length;
  return (
    <div className="pb-28">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[14px] text-ink-mute">
        <span className="rounded-full bg-forest px-3 py-1 font-bold text-white">目前第 {version} 版</span>
        <span>{fmtDateTime(versionAt)} 生效・{versions[0]?.reason ?? ''}</span>
      </div>
      <div className="mb-5 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={cn('rounded-xl border-2 px-4 py-2 text-[15px] font-bold transition', tab === t.key ? 'border-forest bg-forest text-white' : 'border-line bg-white text-ink hover:border-sprout')}>
            {t.label}{t.key === 'history' ? `（${versions.length}）` : ''}
          </button>
        ))}
      </div>
      {msg && (
        <div role="status" className={cn('mb-4 rounded-xl px-4 py-3 font-bold', msg.ok ? 'bg-sprout-50 text-forest' : 'bg-red-50 text-red-700')}>{msg.text}</div>
      )}
      {errCount > 0 && (
        <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-red-700">
          <div className="flex items-center gap-2 font-bold"><AlertTriangle className="h-4 w-4" />有 {errCount} 個欄位需要修正</div>
          <ul className="mt-1 list-disc pl-5 text-[14px]">{Object.values(errors).slice(0, 12).map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      {tab === 'mapping' && <MappingTab cfg={cfg} setCfg={setCfg} templates={templates} types={types} errors={errors} />}
      {tab === 'indicators' && <IndicatorsTab cfg={cfg} setCfg={setCfg} errors={errors} templates={templates} />}
      {tab === 'types' && <TypesTab cfg={cfg} setCfg={setCfg} types={types} errors={errors} />}
      {tab === 'global' && <GlobalTab cfg={cfg} setCfg={setCfg} errors={errors} />}
      {tab === 'history' && <HistoryTab versions={versions} />}

      {/* 儲存列 */}
      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 shadow-lg backdrop-blur lg:left-[280px]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <span className="font-bold text-ink">設定已修改，尚未儲存。儲存前會先列出受影響的問卷模板與活動。</span>
            <div className="flex gap-2">
              <button className="btn-outline btn-sm" onClick={() => { setCfg(initial); setErrors({}); setPreview(null); }} disabled={busy}><RotateCcw className="h-4 w-4" />放棄修改</button>
              <button className="btn-primary btn-sm" onClick={doPreview} disabled={busy}><Eye className="h-4 w-4" />{busy ? '計算中…' : '預覽影響並儲存'}</button>
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="變更預覽">
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl sm:p-6">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[21px]">變更預覽</h2>
                <p className="text-[15px] text-ink-mute">{preview.changes.length} 項變更・影響 {preview.affected.templates.length} 份問卷模板、{preview.affected.events.length} 場活動</p>
              </div>
              <button className="btn-ghost btn-sm" onClick={() => setPreview(null)} aria-label="關閉"><X className="h-5 w-5" /></button>
            </div>
            {Object.keys(preview.errors).length > 0 && (
              <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-red-700">
                <b>尚有 {Object.keys(preview.errors).length} 個欄位需要修正，修正後才能儲存：</b>
                <ul className="mt-1 list-disc pl-5 text-[14px]">{Object.values(preview.errors).slice(0, 20).map((e) => <li key={e}>{e}</li>)}</ul>
              </div>
            )}
            <ChangeList changes={preview.changes} />
            <AffectedView affected={preview.affected} />
            <div className="mt-5 rounded-2xl bg-canvas/70 p-4">
              <label className="label" htmlFor="sroi-reason">變更原因（必填，會寫入變更歷程）</label>
              <textarea id="sroi-reason" className="input min-h-[80px] py-2" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：依總部 2027/01 會議核定 A1 單價與折減率" />
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button className="btn-outline btn-sm" onClick={() => setPreview(null)}>返回修改</button>
                <button className="btn-primary btn-sm" onClick={doSave} disabled={busy || !preview.changes.length || Object.keys(preview.errors).length > 0}>
                  <Save className="h-4 w-4" />{busy ? '儲存中…' : '確認儲存並重算'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const AREA: Record<SroiChange['area'], string> = { global: '全域係數', indicator: '成果指標', type: '活動類型', mapping: '題目對應' };
const show = (v: unknown) => (v === null || v === undefined || v === '' ? '（空白）' : Array.isArray(v) ? v.join('、') : typeof v === 'boolean' ? (v ? '是' : '否') : String(v));

export function ChangeList({ changes }: { changes: SroiChange[] }) {
  if (!changes.length) return <p className="rounded-xl bg-canvas p-4 text-ink-mute">沒有變更。</p>;
  return (
    <div className="overflow-x-auto">
      <table className="table-base min-w-[720px]">
        <thead><tr><th>類別</th><th>項目</th><th>欄位</th><th>修改前</th><th>修改後</th></tr></thead>
        <tbody>
          {changes.map((c, i) => (
            <tr key={i}>
              <td className="whitespace-nowrap">{AREA[c.area]}</td><td className="font-bold">{c.label}</td><td>{c.field}</td>
              <td className="max-w-[260px] break-words text-[14px] text-ink-mute">{show(c.before)}</td><td className="max-w-[260px] break-words text-[14px] font-bold">{show(c.after)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AffectedView({ affected }: { affected: SroiAffected }) {
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <div>
        <h3 className="mb-2 text-[17px]">受影響的問卷模板（{affected.templates.length}）</h3>
        {affected.templates.length === 0 ? <p className="text-[14px] text-ink-mute">無</p> : (
          <ul className="space-y-2">
            {affected.templates.map((t) => (
              <li key={t.setId} className="rounded-xl border border-line p-3">
                <div className="font-bold">{t.name}</div>
                <div className="text-[12px] text-ink-mute">{t.setId}</div>
                <ul className="mt-1 space-y-0.5 text-[13px]">
                  {t.questions.map((q) => <li key={q.qid}><span className="font-mono">{q.qid}</span> {q.label}{q.before !== q.after && <span className="text-ink-mute">：{q.before} → <b className="text-ink">{q.after}</b></span>}</li>)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-[17px]">重算的活動（{affected.events.length}）</h3>
        {affected.events.length === 0 ? <p className="text-[14px] text-ink-mute">無活動的計算結果改變</p> : (
          <div className="overflow-x-auto">
            <table className="table-base min-w-[480px]">
              <thead><tr><th>活動</th><th className="text-right">第 1 年價值</th><th className="text-right">SROI</th></tr></thead>
              <tbody>
                {affected.events.map((e) => (
                  <tr key={e.id}>
                    <td><div className="font-bold">{e.name}</div><div className="text-[12px] text-ink-mute">{e.id}・{e.scope === 'region' ? '督導區活動' : '分會活動'}</div></td>
                    <td className="text-right text-[14px] tabular-nums">{fmtMoney(Math.round(e.before.v1))} → <b>{fmtMoney(Math.round(e.after.v1))}</b></td>
                    <td className="text-right text-[14px] tabular-nums">{ratio(e.before.sroi1)} → <b>{ratio(e.after.sroi1)}</b>
                      {(e.before.sroiForecast !== null || e.after.sroiForecast !== null) && <div className="text-[12px] text-ink-mute">預測 {ratio(e.before.sroiForecast)} → {ratio(e.after.sroiForecast)}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
