'use client';
import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { PinBatchItem, PinBatchKind } from '@/services/pin-batch';
import { cn, fmtDateTime, fmtNum } from '@/lib/util';

type Key = 'area' | 'region_name' | 'temple' | 'code' | 'name' | 'email';
type Field = { k: Key; label: string; ph: string; mono?: boolean; bold?: boolean; small?: boolean };

/** 第二層明細的欄位與搜尋欄位：分會帳號／督導區帳號 */
const FIELDS: Record<PinBatchKind, Field[]> = {
  branch: [
    { k: 'area', label: '區域', ph: '如 北區' },
    { k: 'region_name', label: '隸屬督委會名稱', ph: '如 北市北第四區' },
    { k: 'temple', label: '隸屬團體名稱', ph: '如 台北道場' },
    { k: 'code', label: '分會編號', ph: '如 A103', mono: true },
    { k: 'name', label: '分會名稱', ph: '如 汐止', bold: true },
    { k: 'email', label: '分會信箱', ph: '如 A103@', small: true },
  ],
  region: [
    { k: 'area', label: '區協會名稱', ph: '如 北區' },
    { k: 'code', label: '督導區代號', ph: '如 SZ001', mono: true },
    { k: 'name', label: '隸屬督委會名稱', ph: '如 基隆第一區', bold: true },
    { k: 'email', label: '督導區信箱', ph: '如 SZ001@', small: true },
  ],
};
const STATUS: Record<string, [string, string]> = {
  sent: ['已寄出', 'bg-sprout-50 text-sprout-700'], failed: ['失敗', 'bg-red-50 text-red-700'],
  skipped: ['略過', 'bg-gray-100 text-ink-mute'], pending: ['未完成', 'bg-gold-50 text-gold-700'], sending: ['未完成', 'bg-gold-50 text-gold-700'],
};
const empty = { area: '', region_name: '', temple: '', code: '', name: '', email: '' } as Record<Key, string>;

export function BatchDetail({ items, kind = 'branch' }: { items: PinBatchItem[]; kind?: PinBatchKind }) {
  const fields = FIELDS[kind];
  const [f, setF] = useState(empty);
  const rows = useMemo(() => items.filter((it) => fields.every(({ k }) => {
    const q = f[k].trim().toLowerCase().replace(k === 'code' && kind === 'branch' ? /^ach0/ : /^$/, '');
    return !q || String(it[k] ?? '').toLowerCase().includes(q);
  })), [items, f, fields, kind]);
  const any = Object.values(f).some(Boolean);
  return (
    <div className="space-y-5">
      <div className="card p-4">
        <div className={cn('grid items-end gap-3 sm:grid-cols-2', kind === 'region' ? 'lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]' : 'lg:grid-cols-[repeat(6,minmax(0,1fr))_auto]')}>
          {fields.map(({ k, label, ph, mono }) => (
            <div key={k}>
              <label className="label" htmlFor={`d-${k}`}>{label}</label>
              <input id={`d-${k}`} className={cn('input min-h-[44px]', mono && 'font-mono uppercase')} placeholder={ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </div>
          ))}
          <button type="button" className="btn-ghost btn-sm min-h-[44px] whitespace-nowrap" disabled={!any} onClick={() => setF(empty)}><RotateCcw className="h-4 w-4" />清除條件</button>
        </div>
      </div>
      <div className="rtable-wrap card overflow-x-auto">
        <table className={cn('table-base rtable', kind === 'region' ? 'min-w-[960px]' : 'min-w-[1200px]')}>
          <thead><tr>{fields.map((c) => <th key={c.k}>{c.label}</th>)}<th>發送日期時間</th><th>結果</th></tr></thead>
          <tbody>
            {rows.map((it) => {
              const [t, c] = STATUS[it.status] ?? STATUS.pending;
              return (
                <tr key={it.id}>
                  {fields.map((col) => (
                    <td key={col.k} className={cn(col.mono ? 'font-mono font-bold text-forest' : 'whitespace-nowrap', col.bold && 'font-bold', col.small && 'text-[14px]')}>{it[col.k] || '—'}</td>
                  ))}
                  <td className="whitespace-nowrap text-[14px] tabular-nums">{fmtDateTime(it.sent_at)}</td>
                  <td className="whitespace-nowrap text-[14px]"><span className={cn('badge', c)}>{t}{it.kind === '重設' ? '（重設）' : ''}</span>
                    {it.status === 'sent' && it.sent_to && it.sent_to !== it.email && <span className="block text-[12px] text-ink-mute">寄到 {it.sent_to}</span>}
                    {it.error && <span className="block max-w-[260px] whitespace-normal text-[12px] text-red-700">{it.error}</span>}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={fields.length + 2} className="py-10 text-center text-ink-mute">沒有符合條件的資料</td></tr>}
          </tbody>
        </table>
        <div className="border-t border-line px-4 py-3 text-[15px] text-ink-mute">共 {fmtNum(rows.length)} 筆{any && `（全部 ${fmtNum(items.length)} 筆）`}</div>
      </div>
    </div>
  );
}
