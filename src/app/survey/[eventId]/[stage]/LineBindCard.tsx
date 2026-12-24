'use client';
import { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle, Monitor, Smartphone } from 'lucide-react';
import { STAGE_META } from '@/lib/types';
import { cn } from '@/lib/util';

export interface LineBind { url: string; code: string; displayName: string; message?: string; qr?: string }

/**
 * LINE 綁定卡片
 * - 手機：按鈕開啟 LINE 官方帳號，聊天室自動帶入「綁定 XXXXXX」
 * - 電腦：電腦版 LINE 不支援自動帶入訊息 → 提供「複製訊息」與手機掃描 QR Code
 */
export function LineBindCard({ bind }: { bind: LineBind }) {
  const message = bind.message ?? `綁定 ${bind.code}`;
  const [mobile, setMobile] = useState(true);
  const [copied, setCopied] = useState(false);
  const [inFrame, setInFrame] = useState(false); // 嵌入在其他網站（iframe）時，LINE 連結改開新視窗才能喚起 LINE
  useEffect(() => { setInFrame(window.self !== window.top); }, []);

  useEffect(() => {
    setMobile(/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      const t = document.createElement('textarea');
      t.value = message; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch { /* 無法複製時使用者可手動輸入 */ }
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  const name = bind.displayName ? `「${bind.displayName}」` : '';

  return (
    <div className="mx-auto mt-6 max-w-md rounded-2xl border-2 border-[#06C755] p-5 text-left">
      <div className="font-bold text-[#05a648]">最後一步：在 LINE 傳送綁定碼</div>
      <p className="mt-1 text-[15px] text-ink-mute">綁定後，{STAGE_META.T2.short}、{STAGE_META.T3.short}追蹤問卷開放時，會直接用 LINE 通知您並附上填寫連結。</p>

      <div className="my-3 rounded-xl bg-canvas py-3 text-center">
        <div className="text-[14px] text-ink-mute">要傳送的訊息</div>
        <div className="font-mono text-[24px] font-black tracking-[0.15em] text-forest">{message}</div>
      </div>

      {mobile ? (
        <>
          <ol className="mb-3 list-decimal space-y-1 pl-5 text-[16px] text-ink-soft">
            <li>按下方按鈕開啟 LINE{name}官方帳號（尚未加入請先加入好友）</li>
            <li>聊天室會自動帶入「{message}」，直接按「傳送」</li>
            <li>收到「✅ 綁定成功」回覆即完成</li>
          </ol>
          <a href={bind.url} onClick={copy} target={inFrame ? '_blank' : undefined} rel="noreferrer" className="btn w-full bg-[#06C755] text-white hover:bg-[#05b14c]">
            <MessageCircle className="h-5 w-5" />開啟 LINE 傳送
          </a>
          <p className="hint mt-2">若聊天室沒有自動帶入訊息：訊息已複製，在輸入框長按「貼上」後傳送即可。</p>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-[132px_1fr] sm:items-center">
            {bind.qr && (
              <div className="mx-auto w-[132px] rounded-xl border border-line bg-white p-1.5" aria-label="用手機掃描開啟 LINE 綁定"
                dangerouslySetInnerHTML={{ __html: bind.qr }} />
            )}
            <div className="text-[15px] text-ink-soft">
              <div className="mb-1 flex items-center gap-1.5 font-bold text-ink"><Smartphone className="h-4 w-4 text-[#05a648]" />建議：用手機掃描</div>
              手機 LINE 會自動帶入「{message}」，按「傳送」即可。
            </div>
          </div>
          <div className="my-4 flex items-center gap-3 text-[13px] text-ink-mute"><span className="h-px flex-1 bg-line" />或在電腦上完成<span className="h-px flex-1 bg-line" /></div>
          <ol className="mb-3 list-decimal space-y-1 pl-5 text-[15px] text-ink-soft">
            <li>按「複製訊息」</li>
            <li>按「開啟 LINE」，進入{name}官方帳號聊天室</li>
            <li>在輸入框按 <kbd className="rounded border border-line bg-canvas px-1">Ctrl</kbd>＋<kbd className="rounded border border-line bg-canvas px-1">V</kbd> 貼上，再按傳送</li>
          </ol>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={copy} className={cn('btn-outline btn-sm border-[#06C755] text-[#05a648]', copied && 'bg-[#06C755]/10')}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? '已複製' : '複製訊息'}
            </button>
            <a href={bind.url} onClick={copy} target="_blank" rel="noreferrer" className="btn btn-sm bg-[#06C755] text-white hover:bg-[#05b14c]">
              <Monitor className="h-4 w-4" />開啟 LINE
            </a>
          </div>
          <p className="hint mt-2">電腦版 LINE 不會自動帶入訊息，所以需要貼上。</p>
        </>
      )}
      <p className="hint mt-1">綁定碼 30 分鐘內有效。</p>
    </div>
  );
}
