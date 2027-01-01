'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { api } from '@/lib/client';

/** 刪除活動確認視窗：需輸入活動代碼；刪除前系統會先完整封存 */
export function DeleteEventDialog({ id, name, responses, onClose, redirect, apiUrl, branch = false, region = false }: {
  id: string; name: string; responses: number; onClose: () => void; redirect?: string;
  /** 預設為後台 API；前台分會籌備專區傳入分會 API */
  apiUrl?: string; branch?: boolean;
  /** 督導區活動：封存在「督導區活動管理 → 封存區」 */
  region?: boolean;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const match = confirm.trim().toUpperCase() === id.toUpperCase();

  async function del() {
    setBusy(true); setErr('');
    const r = await api(apiUrl ?? `/api/v1/admin/events/${id}`, 'DELETE', { confirm, reason });
    setBusy(false);
    if (!r.ok) return setErr(r.error.message);
    onClose();
    if (redirect) router.push(redirect);
    router.refresh();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="del-title" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id="del-title" className="flex items-center gap-2 text-[21px] text-red-700"><AlertTriangle className="h-6 w-6" />刪除活動</h2>
          <button className="rounded-lg p-1 text-ink-mute hover:bg-canvas" onClick={onClose} aria-label="關閉"><X className="h-5 w-5" /></button>
        </div>
        <p className="text-[16px] text-ink">確定要刪除「<b>{name}</b>」？</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px] text-ink-soft">
          <li>將一併移除 <b className="text-red-700">{responses} 份問卷填答</b>與所有待發送的 LINE 提醒，問卷連結會失效。</li>
          <li>刪除前系統會<b>完整封存</b>這場活動的資料，{branch ? '如需復原請聯繫總會。' : `日後可在「${region ? '督導區活動管理' : '分會活動管理'} → 封存區」一鍵復原。`}</li>
        </ul>
        <label className="label mt-5 text-[15px]" htmlFor="del-confirm">請輸入活動代碼 <code className="rounded bg-canvas px-1.5 font-mono text-forest">{id}</code> 以確認</label>
        <input id="del-confirm" className="input min-h-[46px] font-mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        <label className="label mt-3 text-[15px]" htmlFor="del-reason">刪除原因（選填，會記錄在稽核紀錄）</label>
        <input id="del-reason" className="input min-h-[46px]" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：重複建立、活動取消" />
        {err && <p className="err mt-2">{err}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn-outline btn-sm" onClick={onClose}>取消</button>
          <button className="btn btn-sm bg-red-600 text-white hover:bg-red-700 disabled:opacity-40" disabled={!match || busy} onClick={del}>
            <Trash2 className="h-4 w-4" />{busy ? '刪除中…' : '確定刪除'}
          </button>
        </div>
      </div>
    </div>
  );
}
