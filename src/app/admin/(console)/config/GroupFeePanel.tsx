'use client';
import { useEffect, useRef, useState } from 'react';
import { History, Save } from 'lucide-react';
import { api } from '@/lib/client';
import { DEFAULT_GROUP_FEE, FEE_DATE_TOKEN, FEE_REGION_TOKEN, type GroupFee, buildAccount, checkFeeFormat, checkFeeUnit } from '@/lib/group-fee';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';

type Change = { id: number; actor: string; created_at: string; changes: { field: string; before: string; after: string }[] };
type Data = { fee: GroupFee; history: Change[] };

/** 參數設定 →「植樹功德金設定」頁籤：帳號格式、單筆金額、變更紀錄 */
export function GroupFeePanel() {
  const [data, setData] = useState<Data | null>(null);
  const [format, setFormat] = useState('');
  const [unit, setUnit] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void (async () => {
      const r = await api<Data>('/api/v1/admin/group-fee');
      if (r.ok) { setData(r.data); setFormat(r.data.fee.format); setUnit(String(r.data.fee.unit)); }
      else setMsg({ ok: false, text: r.error.message });
    })();
  }, []);

  const formatErr = format ? checkFeeFormat(format) : '';
  const unitNum = Number(unit);
  const unitErr = unit === '' ? '' : checkFeeUnit(unitNum);
  const sample = !formatErr && format ? buildAccount(format, '2027-04-25', 'SZ070') : '';
  const dirty = !!data && (format.trim() !== data.fee.format || unitNum !== data.fee.unit);

  async function save() {
    const f: Record<string, string> = {};
    const fe = checkFeeFormat(format); if (fe) f.format = fe;
    const ue = unit === '' ? '請輸入植樹功德金（單筆）' : checkFeeUnit(unitNum); if (ue) f.unit = ue;
    setFields(f); if (Object.keys(f).length) return;
    setBusy(true);
    const r = await api<{ fee: GroupFee; changed: boolean; history: Change[] }>('/api/v1/admin/group-fee', 'PUT', { format: format.trim(), unit: unitNum });
    setBusy(false);
    if (!r.ok) { setFields(r.error.fields ?? {}); setMsg({ ok: false, text: r.error.message }); return; }
    setData({ fee: r.data.fee, history: r.data.history }); setFormat(r.data.fee.format); setUnit(String(r.data.fee.unit));
    setMsg({ ok: true, text: r.data.changed ? '已儲存，前台督導區團報專區立即套用新設定' : '設定沒有變更' });
  }

  return (
    <div className="card space-y-6 p-5 sm:p-6">
          {!data && !msg && <p className="text-ink-mute">載入中…</p>}
          {data && (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <div>
                <label className="label" htmlFor="fee-format">帳號格式 *</label>
                <input ref={first} id="fee-format" className="input font-mono" value={format} maxLength={100}
                  onChange={(e) => { setFormat(e.target.value); setFields((x) => ({ ...x, format: '' })); setMsg(null); }} />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[FEE_DATE_TOKEN, FEE_REGION_TOKEN].map((t) => (
                    <button key={t} type="button" className="badge bg-forest-50 text-forest hover:bg-sprout-50" onClick={() => setFormat((f) => f + t)}>插入 {t}</button>
                  ))}
                  <button type="button" className="badge bg-canvas text-ink-soft" onClick={() => setFormat(DEFAULT_GROUP_FEE.format)}>恢復預設格式</button>
                </div>
                <p className="hint mt-1.5">{FEE_DATE_TOKEN}＝活動日期的民國年月日 7 碼（如 2027/04/25 → 1160425）；{FEE_REGION_TOKEN}＝督導區代號的數字 3 碼（如 SZ070 → 070）；其餘只能是數字。</p>
                {(fields.format || formatErr) && <p className="err">{fields.format || formatErr}</p>}
                {sample && <p className="mt-1 text-[15px]">範例（活動日期 2027/04/25、督導區 SZ070）：<span className="font-mono font-bold text-forest">{sample}</span><span className="ml-1 text-ink-mute">（{sample.length} 碼）</span></p>}
              </div>
              <div className="max-w-xs">
                <label className="label" htmlFor="fee-unit">植樹功德金（單筆）*</label>
                <div className="flex items-center gap-2">
                  <span className="text-ink-soft">NT$</span>
                  <input id="fee-unit" className="input tabular-nums" inputMode="numeric" value={unit}
                    onChange={(e) => { setUnit(e.target.value.replace(/[^\d]/g, '')); setFields((x) => ({ ...x, unit: '' })); setMsg(null); }} />
                  <span className="whitespace-nowrap text-ink-soft">元／人</span>
                </div>
                {(fields.unit || unitErr) && <p className="err">{fields.unit || unitErr}</p>}
              </div>
              <p className="hint">前台團報金額＝完整填寫的團報名單人數 × 植樹功德金（單筆）。儲存後立即套用到前台督導區團報專區。</p>
              {msg && <p className={cn('rounded-xl px-4 py-2.5 font-bold', msg.ok ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>{msg.text}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn-primary" disabled={busy || !dirty}><Save className="h-4 w-4" />{busy ? '儲存中…' : dirty ? '儲存設定' : '尚未變更'}</button>
              </div>
            </form>
          )}
          {!data && msg && <p className="rounded-xl bg-red-50 px-4 py-2.5 font-bold text-red-700">{msg.text}</p>}

          {data && (
            <section>
              <h3 className="mb-2 flex items-center gap-1.5 text-[17px]"><History className="h-4 w-4 text-forest" />變更紀錄</h3>
              {data.history.length === 0 ? <p className="text-[15px] text-ink-mute">尚無變更（目前為預設值：帳號格式 {DEFAULT_GROUP_FEE.format}、單筆 NT$ {fmtNum(DEFAULT_GROUP_FEE.unit)}）</p> : (
                <div className="rtable-wrap overflow-x-auto rounded-xl border border-line">
                  <table className="table-base rtable text-[14px]">
                    <thead><tr><th className="whitespace-nowrap">變更日期時間</th><th>變更資料</th><th>變更前</th><th>變更後</th></tr></thead>
                    <tbody>
                      {data.history.flatMap((h) => h.changes.map((c, i) => (
                        <tr key={`${h.id}-${i}`}>
                          <td className="whitespace-nowrap tabular-nums">{fmtDateTime(h.created_at)}</td>
                          <td className="whitespace-nowrap font-bold">{c.field}</td>
                          <td className="font-mono text-ink-mute">{c.field.includes('單筆') ? `NT$ ${fmtNum(Number(c.before))}` : c.before}</td>
                          <td className="font-mono">{c.field.includes('單筆') ? `NT$ ${fmtNum(Number(c.after))}` : c.after}</td>
                        </tr>
                      )))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
    </div>
  );
}
