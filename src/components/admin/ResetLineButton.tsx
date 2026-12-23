'use client';
import { useState } from 'react';
import { AlertTriangle, Unlink, X } from 'lucide-react';
import { api } from '@/lib/client';
import { participantLine } from './ParticipantCell';

/** 後台「重設 LINE 綁定」按鈕＋確認視窗（活動報表、推播發送排程共用） */
export function ResetLineButton({ participantId, phone, name, is_fgs, fgs_branch, supervisor_area, onDone }: {
  participantId: string; phone?: string; name?: string; is_fgs?: boolean | number; fgs_branch?: string; supervisor_area?: string;
  onDone: (r: { ok: boolean; text: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const who = participantLine({ name, is_fgs, fgs_branch, supervisor_area });

  async function go() {
    setBusy(true);
    const r = await api<{ masked: string }>(`/api/v1/admin/participants/${encodeURIComponent(participantId)}/line-reset`, 'POST');
    setBusy(false);
    setOpen(false);
    onDone(r.ok
      ? { ok: true, text: `已重設 ${r.data.masked} 的 LINE 綁定。請通知參加者重新開啟問卷連結、輸入手機號碼後重新綁定 LINE。` }
      : { ok: false, text: r.error.message });
  }

  return (
    <>
      <button type="button" className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-bold text-ink-soft underline-offset-2 hover:text-red-700 hover:underline"
        onClick={() => setOpen(true)}>
        <Unlink className="h-3.5 w-3.5" />重設 LINE 綁定
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4 text-left" role="dialog" aria-modal="true" aria-labelledby="reset-line-title" onClick={() => !busy && setOpen(false)}>
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between">
              <h2 id="reset-line-title" className="text-[21px]">確定要重設此參加者的 LINE 綁定嗎？</h2>
              <button onClick={() => setOpen(false)} className="rounded-lg p-1 text-ink-mute hover:bg-canvas" aria-label="關閉" disabled={busy}><X className="h-5 w-5" /></button>
            </div>
            <dl className="rounded-xl border border-line">
              <div className="grid grid-cols-[5rem_1fr] gap-3 px-4 py-3">
                <dt className="text-ink-mute">參加者：</dt>
                <dd className="font-bold text-ink">{phone || '—'}{who ? <span className="block text-[14px] font-normal text-ink-soft">{who}</span> : null}</dd>
              </div>
            </dl>
            <p className="mt-3 flex items-start gap-1.5 text-[15px] text-[#8a6a12]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              重設後原 LINE 帳號將不再收到提醒，參加者需重新傳送綁定碼。請記得通知參加者：重新開啟問卷連結、輸入手機號碼後，依畫面指示綁定 LINE。
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button className="btn-outline btn-sm" onClick={() => setOpen(false)} disabled={busy}>取消</button>
              <button className="btn-sm inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 font-bold text-white hover:bg-red-700 disabled:opacity-60" onClick={go} disabled={busy}>
                <Unlink className="h-4 w-4" />{busy ? '重設中…' : '確定重設'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
