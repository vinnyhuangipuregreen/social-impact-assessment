'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Search, Send, X } from 'lucide-react';
import { api } from '@/lib/client';
import { STAGE_META, type NotificationRow } from '@/lib/types';
import { cn, fmtDateTime } from '@/lib/util';
import { ParticipantCell, participantLine } from '@/components/admin/ParticipantCell';
import { ResetLineButton } from '@/components/admin/ResetLineButton';
import { CopyButton } from '@/components/ClientBits';
import { rebindNoticeText } from '@/lib/rebind';

type Tab = 'due' | 'upcoming' | 'log';
interface Stats { due: number; upcoming: number; sent: number; failed: number; skipped: number }
type Result = { processed: number; sent: number; failed: number; skipped: number; driver: string; reasons: string[] };

const STATUS: Record<string, [string, string]> = {
  pending: ['待發送', 'bg-gold-50 text-gold-700'],
  sending: ['發送中', 'bg-gold-50 text-gold-700'],
  sent: ['已發送', 'bg-sprout-50 text-sprout-700'],
  failed: ['失敗', 'bg-red-50 text-red-700'],
  skipped: ['略過', 'bg-canvas text-ink-mute'],
};
const CHANNEL: Record<string, string> = { line: 'LINE', sms: '簡訊', mock: '模擬', webhook: 'Webhook', email: 'Email' };
const SCOPE: Record<Tab, string> = { due: 'due', upcoming: 'upcoming', log: 'all' };

const who = (n: NotificationRow) => participantLine({ name: n.participant_name, is_fgs: n.is_fgs, fgs_branch: n.fgs_branch, supervisor_area: n.supervisor_area });

/** 重新綁定 LINE 的通知文字（含活動名稱、問卷連結、步驟），供分會幹部轉給參加者 */
function rebindText(n: NotificationRow): string {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return rebindNoticeText({ eventName: n.event_name ?? '', url: `${origin}/survey/${n.event_id}/${n.rebind_stage}`, opensOn: n.rebind_opens_on });
}

/** 日期與時間分兩行，讓表格不需要橫向捲動 */
function DateTime({ iso }: { iso: string | null | undefined }) {
  const s = fmtDateTime(iso);
  const [d, t] = s.split(' ');
  return t ? <span className="leading-snug">{d}<span className="block text-ink-mute">{t}</span></span> : <span>{s}</span>;
}

/** 確認單筆發送的彈跳視窗 */
function ConfirmSend({ n, busy, onCancel, onConfirm }: { n: NotificationRow; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const rows: [string, string][] = [
    ['活動', n.event_name ?? n.event_id],
    ['階段', STAGE_META[n.stage].label],
    ['參加者', `${n.phone_masked ?? ''}${who(n) ? `（${who(n)}）` : ''}`],
    ['通道', CHANNEL[n.channel] ?? n.channel],
  ];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="send-title" onClick={onCancel}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <h2 id="send-title" className="text-[21px]">確定要發送這筆資料？</h2>
          <button onClick={onCancel} className="rounded-lg p-1 text-ink-mute hover:bg-canvas" aria-label="關閉"><X className="h-5 w-5" /></button>
        </div>
        <dl className="divide-y divide-line rounded-xl border border-line">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[5rem_1fr] gap-3 px-4 py-3">
              <dt className="text-ink-mute">{k}：</dt><dd className="font-bold text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {(n.send_count ?? 0) > 0 && (
          <p className="mt-3 flex items-start gap-1.5 text-[15px] text-[#8a6a12]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />這筆已發送過 {n.send_count} 次，再按一次會重新發送給參加者。
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn-outline btn-sm" onClick={onCancel} disabled={busy}>取消</button>
          <button className="btn-primary btn-sm" onClick={onConfirm} disabled={busy}><Send className="h-4 w-4" />{busy ? '發送中…' : '確定發送'}</button>
        </div>
      </div>
    </div>
  );
}

export function NotificationCenter({ stats: initialStats, due, upcoming, recent, onResult }: {
  stats: Stats; due: NotificationRow[]; upcoming: NotificationRow[]; recent: NotificationRow[];
  onResult: (m: { ok: boolean; text: string }) => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('due');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<NotificationRow[] | null>(null); // null = 使用伺服器初始資料
  const [stats, setStats] = useState(initialStats);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<NotificationRow | null>(null);
  const [busy, setBusy] = useState('');
  const reqId = useRef(0);

  useEffect(() => { setStats(initialStats); }, [initialStats]);

  async function load(t: Tab = tab, keyword = q) {
    const id = ++reqId.current;
    setLoading(true);
    const r = await api<{ stats: Stats; items: NotificationRow[] }>(`/api/v1/admin/notifications?scope=${SCOPE[t]}&q=${encodeURIComponent(keyword.trim())}`);
    if (id !== reqId.current) return;
    setLoading(false);
    if (r.ok) { setRows(r.data.items); setStats(r.data.stats); }
  }

  // 搜尋：輸入停頓 300ms 後查詢（伺服器端搜尋，涵蓋全部資料而非只有目前畫面）
  useEffect(() => {
    if (!q.trim()) { setRows(null); return; }
    const t = setTimeout(() => load(tab, q), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab]);

  const base = tab === 'due' ? due : tab === 'upcoming' ? upcoming : recent;
  const list = rows ?? base;

  async function dispatch(ids?: string[]) {
    setBusy(ids?.length === 1 ? ids[0] : 'bulk');
    const r = await api<Result>('/api/v1/admin/notifications', 'POST', ids ? { ids } : {});
    setBusy('');
    setConfirm(null);
    if (r.ok) {
      const d = r.data;
      onResult({ ok: d.failed === 0 && d.sent > 0, text: `【${d.driver}】處理 ${d.processed} 則：成功 ${d.sent}、略過 ${d.skipped}、失敗 ${d.failed}${d.reasons.length ? `。原因：${d.reasons.join('；')}` : ''}` });
      setSelected([]);
      if (q.trim()) await load(); else router.refresh();
    } else onResult({ ok: false, text: r.error.message });
  }

  return (
    <section id="scheduler" className="card scroll-mt-6 p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px]">推播排程中心與發送日誌</h2>
          <p className="text-[15px] text-ink-mute">到期 {stats.due} · 未到期 {stats.upcoming} · 已發送 {stats.sent} · 失敗 {stats.failed} · 略過 {stats.skipped}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {selected.length > 0 && <button className="btn-outline btn-sm" onClick={() => dispatch(selected)} disabled={!!busy}><Send className="h-4 w-4" />發送選取（{selected.length}）</button>}
          <button className="btn-gold btn-sm" onClick={() => dispatch()} disabled={!!busy || stats.due === 0}><Send className="h-4 w-4" />{busy === 'bulk' ? '發送中…' : `立即發送到期推播（${stats.due}）`}</button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {([['due', `到期待發（${stats.due}）`], ['upcoming', `未來排程（${stats.upcoming}）`], ['log', '發送日誌']] as const).map(([k, l]) => (
            <button key={k} onClick={() => { setTab(k); setSelected([]); if (!q.trim()) setRows(null); }}
              className={cn('rounded-full px-4 py-2 text-[15px] font-bold', tab === k ? 'bg-forest text-white' : 'bg-canvas text-ink-soft')}>{l}</button>
          ))}
        </div>
        <div className="relative w-full sm:w-[340px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
          <input className="input min-h-[44px] pl-9 pr-9" placeholder="搜尋活動、手機末碼、姓名、分會" value={q} onChange={(e) => setQ(e.target.value)} aria-label="搜尋推播" />
          {q && <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-mute hover:bg-canvas" onClick={() => setQ('')} aria-label="清除搜尋"><X className="h-4 w-4" /></button>}
        </div>
      </div>
      {q.trim() && <p className="mb-2 text-[14px] text-ink-mute">{loading ? '搜尋中…' : `找到 ${list.length} 筆${list.length >= 200 ? '（最多顯示 200 筆，請輸入更精確的關鍵字）' : ''}`}</p>}

      <div className="rtable-wrap -mx-5 overflow-auto sm:-mx-6 md:max-h-[520px]">
        <table className="table-base rtable nc-table w-full">
          <thead className="sticky top-0 z-[1]">
            <tr>
              <th className="w-8"></th><th>活動</th><th>階段</th><th>參加者</th><th>通道</th><th>排程時間</th><th>發送時間</th>
              <th className="text-center">發送<br />次數</th><th>狀態</th><th className="text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {list.map((n) => (
              <tr key={n.id}>
                <td><input type="checkbox" className="h-5 w-5 accent-forest" aria-label="選取" checked={selected.includes(n.id)} disabled={!!n.stage_locked || !!n.waiting_for}
                  onChange={(e) => setSelected(e.target.checked ? [...selected, n.id] : selected.filter((x) => x !== n.id))} /></td>
                <td className="min-w-[160px] font-bold leading-snug">{n.event_name}</td>
                <td className="min-w-[72px] leading-snug">{STAGE_META[n.stage].label}</td>
                <td>
                  <ParticipantCell wrap phone={n.phone_masked} name={n.participant_name} is_fgs={n.is_fgs} fgs_branch={n.fgs_branch} supervisor_area={n.supervisor_area} />
                  {n.line_bound ? (
                    <div className="mt-1"><ResetLineButton participantId={n.participant_id} phone={n.phone_masked} name={n.participant_name} is_fgs={n.is_fgs}
                      fgs_branch={n.fgs_branch} supervisor_area={n.supervisor_area}
                      onDone={async (m) => { onResult(m); if (m.ok) { if (q.trim()) await load(); else router.refresh(); } }} /></div>
                  ) : null}
                </td>
                <td>{CHANNEL[n.channel] ?? n.channel}</td>
                <td className="whitespace-nowrap tabular-nums"><DateTime iso={n.scheduled_at} /></td>
                <td className="whitespace-nowrap tabular-nums"><DateTime iso={n.sent_at} /></td>
                <td className="text-center tabular-nums">
                  <span className={cn('inline-block min-w-[2rem] rounded-full px-2 py-0.5 font-bold', (n.send_count ?? 0) > 1 ? 'bg-gold-50 text-gold-700' : (n.send_count ?? 0) === 1 ? 'bg-sprout-50 text-sprout-700' : 'text-ink-mute')}>
                    {n.send_count ?? 0}
                  </span>
                </td>
                <td>
                  <span className={cn('badge whitespace-nowrap', STATUS[n.status]?.[1])}>{STATUS[n.status]?.[0] ?? n.status}</span>
                  {n.error && (n.status === 'failed' || n.status === 'skipped') && <div className={cn('max-w-[240px] text-[13px]', n.status === 'failed' ? 'text-red-700' : 'text-ink-mute')}>{n.error}</div>}
                  {!n.line_bound && !!n.rebind_stage && n.error && n.error.includes('LINE') && n.status !== 'sent' && (
                    <div className="mt-1"><CopyButton text={rebindText(n)} label="複製通知文字" /></div>)}
                </td>
                <td className="text-right">
                  <button className="btn-outline btn-sm whitespace-nowrap" onClick={() => setConfirm(n)} disabled={!!busy || !!n.stage_locked || !!n.waiting_for}>
                    <Send className="h-4 w-4" />{(n.send_count ?? 0) > 0 ? '重新發送' : '發送'}
                  </button>
                  {!n.stage_locked && n.waiting_for && <div className="mt-1 text-[13px] leading-snug text-gold-700">等 {n.waiting_for} 填寫後才發送</div>}
                  {!!n.stage_locked && <div className="mt-1 text-[13px] leading-snug text-gold-700">{n.stage} 尚未開放{n.opens_on ? `（${n.opens_on.replace(/-/g, '/')} 開放）` : ''}</div>}
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={10} className="py-8 text-center text-ink-mute">{q.trim() ? '沒有符合搜尋的資料' : '沒有資料'}</td></tr>}
          </tbody>
        </table>
      </div>
      {confirm && <ConfirmSend n={confirm} busy={busy === confirm.id} onCancel={() => setConfirm(null)} onConfirm={() => dispatch([confirm.id])} />}
    </section>
  );
}
