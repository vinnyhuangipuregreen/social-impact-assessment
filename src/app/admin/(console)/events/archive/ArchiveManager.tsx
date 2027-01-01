'use client';
import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Archive, ArchiveRestore, CheckCircle2, ChevronDown, ChevronUp, Search, Trash2, X } from 'lucide-react';
import { api } from '@/lib/client';
import { STAGES, STAGE_META } from '@/lib/types';
import { cn, fmtDate, fmtDateTime } from '@/lib/util';
import type { ArchiveRow } from '@/services/archive';

type Dialog = { kind: 'restore' | 'purge'; row: ArchiveRow } | null;

function Modal({ title, tone, children, onClose }: { title: string; tone: 'green' | 'red'; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="ar-title" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id="ar-title" className={cn('flex items-center gap-2 text-[21px]', tone === 'red' ? 'text-red-700' : 'text-forest')}>
            {tone === 'red' ? <AlertTriangle className="h-6 w-6" /> : <ArchiveRestore className="h-6 w-6" />}{title}
          </h2>
          <button className="rounded-lg p-1 text-ink-mute hover:bg-canvas" onClick={onClose} aria-label="關閉"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ArchiveManager({ rows, base = '/admin/events' }: { rows: ArchiveRow[]; base?: '/admin/events' | '/admin/region-events' }) {
  const region = base === '/admin/region-events';
  const router = useRouter();
  const [q, setQ] = useState('');
  const [show, setShow] = useState<'archived' | 'restored' | 'all'>('archived');
  const [open, setOpen] = useState<string | null>(null);
  const [dlg, setDlg] = useState<Dialog>(null);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{ text: string; href?: string } | null>(null);

  const counts = { archived: rows.filter((r) => !r.restored_at).length, restored: rows.filter((r) => r.restored_at).length };
  const list = useMemo(() => rows.filter((r) => {
    if (show === 'archived' && r.restored_at) return false;
    if (show === 'restored' && !r.restored_at) return false;
    if (!q.trim()) return true;
    const k = q.trim().toUpperCase();
    return [r.event_id, r.event_name, r.branch_code, r.branch_name, r.reason].some((v) => (v ?? '').toUpperCase().includes(k));
  }), [rows, q, show]);

  const openDlg = (kind: 'restore' | 'purge', row: ArchiveRow) => { setDlg({ kind, row }); setConfirm(''); setErr(''); };

  async function act() {
    if (!dlg) return;
    setBusy(true); setErr('');
    const r = dlg.kind === 'restore'
      ? await api<{ eventId: string; responses: number; notifications: number; skipped: number; renamed: boolean; regs?: number }>(`/api/v1/admin/archive/${dlg.row.id}/restore`, 'POST', {})
      : await api(`/api/v1/admin/archive/${dlg.row.id}`, 'DELETE', { confirm });
    setBusy(false);
    if (!r.ok) return setErr(r.error.message);
    if (dlg.kind === 'restore') {
      const d = r.data as { eventId: string; responses: number; notifications: number; skipped: number; renamed: boolean; regs?: number };
      setDone({
        text: `已復原「${dlg.row.event_name}」：${d.responses} 份填答、${d.notifications} 筆推播${d.regs ? `、${d.regs} 筆團報` : ''}${d.skipped ? `（${d.skipped} 筆因參加者或督導區帳號已不存在而略過）` : ''}。${d.renamed ? `原代碼已被使用，活動代碼改為 ${d.eventId}（原代碼仍可開啟）。` : ''}`,
        href: `${base}/${d.eventId}`,
      });
    } else {
      setDone({ text: `「${dlg.row.event_name}」的封存資料已永久刪除。` });
    }
    setDlg(null);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {done && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-sprout-50 px-5 py-3 font-bold text-forest">
          <CheckCircle2 className="h-5 w-5" />{done.text}
          {done.href && <Link href={done.href} className="underline">前往活動</Link>}
        </div>
      )}

      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-2">
          {([['archived', `封存中（${counts.archived}）`], ['restored', `已復原（${counts.restored}）`], ['all', `全部（${rows.length}）`]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setShow(k)}
              className={cn('rounded-full px-4 py-2 text-[15px] font-bold', show === k ? 'bg-forest text-white' : 'bg-canvas text-ink-soft')}>{l}</button>
          ))}
        </div>
        <div className="relative w-full sm:w-[340px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" />
          <input className="input min-h-[44px] pl-9" placeholder="搜尋活動代碼、名稱、分會、刪除原因" value={q} onChange={(e) => setQ(e.target.value)} aria-label="搜尋封存" />
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-12 text-center text-ink-mute">
          <Archive className="h-10 w-10" />{rows.length === 0 ? '封存區目前是空的。刪除活動後，資料會保存在這裡。' : '沒有符合條件的封存資料。'}
        </div>
      ) : (
        <div className="rtable-wrap card overflow-x-auto">
          <table className="table-base rtable min-w-[1080px]">
            <thead>
              <tr><th>活動</th><th>{region ? '團報' : '主辦分會'}</th><th>活動日期</th><th className="text-right">填答</th><th>刪除時間／原因</th><th>狀態</th><th className="text-right">操作</th></tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const isOpen = open === r.id;
                return (
                  <Fragment key={r.id}>
                    <tr className={cn(isOpen && 'bg-sprout-50/60')}>
                      <td>
                        <div className="font-bold text-ink">{r.event_name}</div>
                        <div className="font-mono text-[13px] text-ink-mute">{r.event_id}{r.type ? ` · ${r.type}` : ''}</div>
                      </td>
                      <td className="whitespace-nowrap">{region ? `${r.group_regs} 個督導區・${r.group_members} 人` : `${r.branch_code} ${r.branch_name}`}</td>
                      <td className="whitespace-nowrap tabular-nums">{r.event_date ? fmtDate(r.event_date) : '—'}</td>
                      <td className="text-right tabular-nums">{r.responses} 份</td>
                      <td>
                        <div className="whitespace-nowrap tabular-nums">{fmtDateTime(r.deleted_at)}</div>
                        <div className="max-w-[240px] text-[13px] text-ink-mute">{r.deleted_by}{r.reason ? `：${r.reason}` : ''}</div>
                      </td>
                      <td>
                        {r.restored_at ? (
                          <div>
                            <span className="badge whitespace-nowrap bg-sprout-50 text-sprout-700">已復原</span>
                            <div className="mt-1 whitespace-nowrap text-[13px] text-ink-mute">{fmtDateTime(r.restored_at)}</div>
                            {r.restored_event_id && <Link href={`${base}/${r.restored_event_id}`} className="text-[13px] font-bold text-forest hover:underline">{r.restored_event_id}</Link>}
                          </div>
                        ) : <span className="badge whitespace-nowrap bg-gold-50 text-gold-700">封存中</span>}
                      </td>
                      <td>
                        <div className="flex justify-end gap-2">
                          <button className={cn('btn-sm whitespace-nowrap', isOpen ? 'btn-primary' : 'btn-outline')} onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen}>
                            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}內容
                          </button>
                          {!r.restored_at && (
                            <button className="btn-primary btn-sm whitespace-nowrap" onClick={() => openDlg('restore', r)}><ArchiveRestore className="h-4 w-4" />復原</button>
                          )}
                          <button className="btn-outline btn-sm whitespace-nowrap border-red-300 text-red-700 hover:bg-red-50" onClick={() => openDlg('purge', r)}>
                            <Trash2 className="h-4 w-4" />永久刪除
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={7} className="bg-canvas/60 p-4">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                            {STAGES.map((s) => (
                              <div key={s} className="rounded-xl bg-white p-3">
                                <div className="text-[14px] text-ink-mute">{STAGE_META[s].label}</div>
                                <div className="text-[22px] font-black tabular-nums">{r.stage_counts[s]} <span className="text-[14px] font-normal text-ink-mute">份</span></div>
                              </div>
                            ))}
                            <div className="rounded-xl bg-white p-3">
                              <div className="text-[14px] text-ink-mute">LINE 推播紀錄</div>
                              <div className="text-[22px] font-black tabular-nums">{r.notifications} <span className="text-[14px] font-normal text-ink-mute">筆</span></div>
                            </div>
                          </div>
                          <p className="mt-3 text-[14px] text-ink-mute">封存編號 {r.id}</p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {dlg?.kind === 'restore' && (
        <Modal title="復原活動" tone="green" onClose={() => setDlg(null)}>
          <p className="text-[16px]">確定要復原「<b>{dlg.row.event_name}</b>」？</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px] text-ink-soft">
            <li>活動資料、<b>{dlg.row.responses} 份問卷填答</b>、{dlg.row.notifications} 筆 LINE 推播與週期紀錄會全部寫回。</li>
            <li>問卷連結與 QR Code 恢復可用；若原代碼 {dlg.row.event_id} 已被其他活動使用，會自動改用新代碼，原代碼仍可開啟。</li>
            <li>刪除期間到期但未發送的推播，復原後會出現在「推播發送排程 → 到期待發」，請確認後再發送。</li>
          </ul>
          {err && <p className="err mt-3">{err}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button className="btn-outline btn-sm" onClick={() => setDlg(null)}>取消</button>
            <button className="btn-primary btn-sm" disabled={busy} onClick={act}><ArchiveRestore className="h-4 w-4" />{busy ? '復原中…' : '確定復原'}</button>
          </div>
        </Modal>
      )}

      {dlg?.kind === 'purge' && (
        <Modal title="永久刪除封存資料" tone="red" onClose={() => setDlg(null)}>
          <p className="text-[16px]">確定要永久刪除「<b>{dlg.row.event_name}</b>」的封存資料？</p>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px] text-ink-soft">
            <li><b className="text-red-700">刪除後無法再復原</b>，包含 {dlg.row.responses} 份問卷填答。</li>
            {dlg.row.restored_at && <li>這筆已復原為活動 {dlg.row.restored_event_id}，刪除封存紀錄不會影響已復原的活動。</li>}
          </ul>
          <label className="label mt-5 text-[15px]" htmlFor="purge-confirm">請輸入活動代碼 <code className="rounded bg-canvas px-1.5 font-mono text-forest">{dlg.row.event_id}</code> 以確認</label>
          <input id="purge-confirm" className="input min-h-[46px] font-mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          {err && <p className="err mt-2">{err}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button className="btn-outline btn-sm" onClick={() => setDlg(null)}>取消</button>
            <button className="btn btn-sm bg-red-600 text-white hover:bg-red-700 disabled:opacity-40"
              disabled={busy || confirm.trim().toUpperCase() !== dlg.row.event_id.toUpperCase()} onClick={act}>
              <Trash2 className="h-4 w-4" />{busy ? '刪除中…' : '永久刪除'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
