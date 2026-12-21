'use client';
import { useState } from 'react';
import { CheckCircle2, CircleAlert, ShieldCheck } from 'lucide-react';
import type { NotificationRow } from '@/lib/types';
import { cn, fmtDateTime } from '@/lib/util';
import { NotificationCenter } from '../settings/NotificationCenter';

type Stats = { due: number; upcoming: number; sent: number; failed: number; skipped: number };
type AuditRow = { id: number; actor: string; action: string; target: string; detail: string; created_at: string };

/** 推播發送排程：排程中心＋資安檢查表＋稽核日誌 */
export function SchedulePanel({ stats, due, upcoming, recent, audit, env, origin }: {
  stats: Stats; due: NotificationRow[]; upcoming: NotificationRow[]; recent: NotificationRow[];
  audit: AuditRow[]; env: Record<string, boolean>; origin: string;
}) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const checks: [boolean, string, string][] = [
    [true, '個資遮罩', '畫面、報表一律顯示 0912-***-678；姓名僅存於資料庫不對外輸出'],
    [env.PHONE_HASH_SECRET, '手機雜湊金鑰 PHONE_HASH_SECRET', 'HMAC-SHA256(金鑰, 手機)；未設定時使用開發用金鑰，正式環境務必設定且不可更換'],
    [env.SESSION_SECRET, 'Session 簽章金鑰 SESSION_SECRET', '分會與後台登入 Cookie 皆為 HttpOnly + HMAC 簽章'],
    [env.ADMIN_PASSWORD, '後台密碼 ADMIN_PASSWORD', '未設定時使用預設密碼，正式環境請務必設定'],
    [env.CRON_SECRET, '排程金鑰 CRON_SECRET', 'Vercel Cron 每日 09:00（台北）呼叫 /api/v1/cron/notifications 自動發送'],
    [env.TURSO, 'Turso 雲端資料庫', '未設定時使用本機 SQLite（Mock 模式）'],
    [env.HTTPS, 'HTTPS 傳輸', `目前網址：${origin}`],
    [true, '登入限流與安全標頭', '登入每分鐘限 8～10 次；已啟用 X-Frame-Options、nosniff、Referrer-Policy'],
  ];

  return (
    <div className="space-y-6">
      {msg && <p className={cn('rounded-xl px-4 py-3 font-bold', msg.ok ? 'bg-sprout-50 text-[#2F5203]' : 'bg-red-50 text-red-700')}>{msg.text}</p>}
      <NotificationCenter stats={stats} due={due} upcoming={upcoming} recent={recent} onResult={(m) => { setMsg(m); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-[19px]"><ShieldCheck className="text-sprout" />資安與防火牆檢查表</h2>
          <ul className="space-y-3">
            {checks.map(([ok, t, d]) => (
              <li key={t} className="flex gap-3">
                {ok ? <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-sprout" /> : <CircleAlert className="mt-0.5 h-6 w-6 shrink-0 text-gold" />}
                <div><div className="font-bold">{t}{!ok && <span className="ml-2 text-[14px] text-gold-700">建議設定</span>}</div><div className="text-[15px] text-ink-mute">{d}</div></div>
              </li>
            ))}
          </ul>
          <div className="mt-5 rounded-xl bg-canvas p-4 text-[15px] text-ink-soft">
            <b className="text-ink">Cloudflare 建議：</b>將 /admin、/api/v1/admin 加入 WAF 規則（限台灣 IP 或 Access 驗證）；/api/v1/survey 設定 Rate Limiting（每 IP 每分鐘 30 次）；LINE Webhook 來源 IP 加入白名單。
          </div>
        </section>
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 text-[19px]">稽核日誌</h2>
          <ul className="max-h-[420px] divide-y divide-line overflow-auto text-[15px]">
            {audit.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 py-2">
                <span><b className="text-forest">{a.actor}</b> · {a.action} <span className="text-ink-mute">{a.target}</span>{a.detail && <div className="text-[13px] text-ink-mute">{a.detail}</div>}</span>
                <span className="shrink-0 text-ink-mute">{fmtDateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
