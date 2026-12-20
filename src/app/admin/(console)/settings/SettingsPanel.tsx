'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, CircleAlert, PlugZap, Save, Send, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/client';
import type { NotificationRow } from '@/lib/types';
import { STAGE_META } from '@/lib/types';
import { cn, fmtDateTime } from '@/lib/util';

type Stats = { due: number; upcoming: number; sent: number; failed: number; skipped: number };
type AuditRow = { id: number; actor: string; action: string; target: string; detail: string; created_at: string };
type Flex = { altText: string; contents: { header: { contents: { text: string }[] }; body: { contents: { text: string }[] }; footer: { contents: { action: { label: string; uri: string } }[] } } };

const STATUS: Record<string, [string, string]> = {
  pending: ['待發送', 'bg-gold-50 text-gold-700'], sent: ['已發送', 'bg-sprout-50 text-sprout-700'],
  failed: ['失敗', 'bg-red-50 text-red-700'], skipped: ['略過', 'bg-gray-100 text-ink-mute'],
};

export function SettingsPanel({ settings, stats, due, upcoming, recent, audit, flex, env, origin, lineStats }: {
  settings: Record<string, string>; stats: Stats; due: NotificationRow[]; upcoming: NotificationRow[]; recent: NotificationRow[];
  audit: AuditRow[]; flex: Flex | null; env: Record<string, boolean>; origin: string;
  lineStats: { total: number; valid: number; invalid: number; none: number };
}) {
  const router = useRouter();
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState<'due' | 'upcoming' | 'log'>('due');
  const [selected, setSelected] = useState<string[]>([]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setS({ ...s, [k]: e.target.value });

  async function save() {
    setBusy('save');
    const r = await api<Record<string, string>>('/api/v1/admin/settings', 'PUT', s);
    setBusy('');
    if (r.ok) { setS(r.data); setMsg({ ok: true, text: '設定已儲存' }); router.refresh(); } else setMsg({ ok: false, text: r.error.message });
  }
  async function test() {
    setBusy('test');
    await api('/api/v1/admin/settings', 'PUT', s);
    const r = await api<{ ok: boolean; message: string }>('/api/v1/admin/settings/test', 'POST', { driver: s.notify_driver });
    setBusy('');
    setMsg(r.ok ? { ok: r.data.ok, text: r.data.message } : { ok: false, text: r.error.message });
  }
  async function dispatch(ids?: string[]) {
    setBusy('send');
    const r = await api<{ processed: number; sent: number; failed: number; skipped: number; driver: string; reasons: string[] }>('/api/v1/admin/notifications', 'POST', ids ? { ids } : {});
    setBusy('');
    if (r.ok) {
      const d = r.data;
      setMsg({ ok: d.failed === 0 && d.sent > 0, text: `【${d.driver}】處理 ${d.processed} 則：成功 ${d.sent}、略過 ${d.skipped}、失敗 ${d.failed}${d.reasons.length ? `。原因：${d.reasons.join('；')}` : ''}` });
      setSelected([]); router.refresh();
    }
    else setMsg({ ok: false, text: r.error.message });
  }

  const rows = tab === 'due' ? due : tab === 'upcoming' ? upcoming : recent;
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
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 text-[19px]">推播通道</h2>
          <div className="grid grid-cols-3 gap-2">
            {[['mock', 'Mock 模擬'], ['webhook', 'Webhook / Email'], ['line', 'LINE OA Plus']].map(([k, l]) => (
              <button key={k} onClick={() => setS({ ...s, notify_driver: k })} className={cn('min-h-[56px] rounded-xl border-2 font-bold', s.notify_driver === k ? 'border-forest bg-forest text-white' : 'border-line bg-white hover:border-sprout')}>{l}</button>
            ))}
          </div>
          <div className="mt-5 space-y-4">
            {s.notify_driver === 'webhook' && <div><label className="label">Webhook URL</label><input className="input" value={s.webhook_url ?? ''} onChange={set('webhook_url')} placeholder="https://hooks.example.com/sia" /></div>}
            <div className={cn('space-y-4', s.notify_driver !== 'line' && 'opacity-60')}>
              <div><label className="label">Channel Access Token</label><input className="input font-mono text-[15px]" value={s.line_channel_access_token ?? ''} onChange={set('line_channel_access_token')} placeholder="長效 Channel Access Token" /></div>
              <div><label className="label">Channel Secret</label><input className="input font-mono text-[15px]" value={s.line_channel_secret ?? ''} onChange={set('line_channel_secret')} /></div>
              <div><label className="label">OA Plus API Endpoint</label><input className="input font-mono text-[15px]" value={s.line_api_endpoint ?? ''} onChange={set('line_api_endpoint')} /></div>
              <div><label className="label">Webhook URL（填入 LINE Developers）</label><input className="input font-mono text-[15px]" readOnly value={`${origin}/api/v1/line/webhook`} />
                <p className="hint">金鑰亦可改以環境變數 LINE_CHANNEL_ACCESS_TOKEN / LINE_CHANNEL_SECRET 設定（優先採用，較安全）。</p></div>
              <div className="rounded-xl bg-canvas p-4 text-[15px]">
                <div className="mb-2 font-bold text-ink">參加者 LINE 綁定狀態{s.line_basic_id && <span className="ml-2 font-mono text-forest">{s.line_display_name} {s.line_basic_id}</span>}</div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-white p-2"><div className="text-[13px] text-ink-mute">已綁定（真實）</div><div className="text-[20px] font-black text-sprout-700">{lineStats.valid}</div></div>
                  <div className="rounded-lg bg-white p-2"><div className="text-[13px] text-ink-mute">模擬／無效 ID</div><div className="text-[20px] font-black text-gold-700">{lineStats.invalid}</div></div>
                  <div className="rounded-lg bg-white p-2"><div className="text-[13px] text-ink-mute">未綁定</div><div className="text-[20px] font-black text-ink-soft">{lineStats.none}</div></div>
                </div>
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-ink-soft">
                  <li>按「測試連線」成功後，系統會記下官方帳號 ID，問卷完成頁的「綁定 LINE」就會改為真實綁定。</li>
                  <li>到 LINE Developers → Messaging API → Webhook URL 填入上方網址並開啟「Use webhook」。<b className="text-gold-700">LINE 無法連到 localhost，需部署到 Vercel（https 網址）後才能完成綁定。</b></li>
                  <li>只有「已綁定（真實）」的參加者會收到 LINE 推播；模擬或未綁定者會記為「略過」，不算失敗。</li>
                </ol>
              </div>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={save} disabled={!!busy}><Save className="h-5 w-5" />儲存設定</button>
            <button className="btn-outline" onClick={test} disabled={!!busy}><PlugZap className="h-5 w-5" />{busy === 'test' ? '測試中…' : '測試連線'}</button>
          </div>
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 text-[19px]">LINE Flex Message 預覽</h2>
          {flex ? (
            <div className="mx-auto max-w-[300px] rounded-[28px] bg-[#8CABD9] p-4">
              <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
                <div className="bg-forest p-4">
                  <div className="text-[12px] font-bold text-gold">{flex.contents.header.contents[0].text}</div>
                  <div className="mt-1 text-[18px] font-bold text-white">{flex.contents.header.contents[1].text}</div>
                </div>
                <div className="space-y-2 p-4">
                  <div className="font-bold">{flex.contents.body.contents[0].text}</div>
                  <div className="text-[14px] text-ink-soft">{flex.contents.body.contents[1].text}</div>
                </div>
                <div className="p-3 pt-0"><div className="rounded-lg bg-sprout py-2.5 text-center text-[15px] font-bold text-white">{flex.contents.footer.contents[0].action.label}</div></div>
              </div>
              <div className="mt-2 text-center text-[12px] text-white">altText：{flex.altText}</div>
            </div>
          ) : <p className="text-ink-mute">目前沒有排程中的推播</p>}
          <h3 className="mb-2 mt-6 text-[17px]">系統選項</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">問卷時間鎖</label><select className="input" value={s.time_lock_mode} onChange={set('time_lock_mode')}><option value="strict">嚴格（依日期自動解鎖）</option><option value="demo">展示模式（全部開放）</option></select></div>
            <div><label className="label">登入頁示範帳號提示</label><select className="input" value={s.demo_hints} onChange={set('demo_hints')}><option value="true">顯示</option><option value="false">隱藏（正式上線）</option></select></div>
            <div className="sm:col-span-2"><label className="label">CORS 白名單（逗號分隔）</label><input className="input" value={s.cors_whitelist ?? ''} onChange={set('cors_whitelist')} placeholder="https://sia.example.org, https://www.example.org" /></div>
          </div>
        </section>
      </div>

      <section id="scheduler" className="card scroll-mt-6 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[19px]">推播排程中心與發送日誌</h2>
            <p className="text-[15px] text-ink-mute">到期 {stats.due} · 未到期 {stats.upcoming} · 已發送 {stats.sent} · 失敗 {stats.failed} · 略過 {stats.skipped}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {selected.length > 0 && <button className="btn-outline btn-sm" onClick={() => dispatch(selected)} disabled={!!busy}><Send className="h-4 w-4" />發送選取（{selected.length}）</button>}
            <button className="btn-gold btn-sm" onClick={() => dispatch()} disabled={!!busy || stats.due === 0}><Send className="h-4 w-4" />{busy === 'send' ? '發送中…' : `立即模擬發送到期推播（${stats.due}）`}</button>
          </div>
        </div>
        <div className="mb-3 flex gap-2">
          {([['due', `到期待發（${stats.due}）`], ['upcoming', `未來排程（${stats.upcoming}）`], ['log', '發送日誌']] as const).map(([k, l]) => (
            <button key={k} onClick={() => { setTab(k); setSelected([]); }} className={cn('rounded-full px-4 py-2 text-[15px] font-bold', tab === k ? 'bg-forest text-white' : 'bg-canvas text-ink-soft')}>{l}</button>
          ))}
        </div>
        <div className="-mx-5 max-h-[460px] overflow-auto sm:-mx-6">
          <table className="table-base min-w-[820px]">
            <thead className="sticky top-0"><tr>{tab !== 'upcoming' && <th className="w-10"></th>}<th>活動</th><th>階段</th><th>參加者</th><th>通道</th><th>排程時間</th><th>發送時間</th><th>狀態</th></tr></thead>
            <tbody>
              {rows.map((n) => (
                <tr key={n.id}>
                  {tab !== 'upcoming' && <td>{(n.status === 'pending' || n.status === 'failed') && <input type="checkbox" className="h-5 w-5 accent-forest" checked={selected.includes(n.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, n.id] : selected.filter((x) => x !== n.id))} />}</td>}
                  <td className="font-bold">{n.event_name}</td><td>{STAGE_META[n.stage].label}</td><td className="font-mono">{n.phone_masked}</td>
                  <td>{n.channel}</td><td className="whitespace-nowrap">{fmtDateTime(n.scheduled_at)}</td><td className="whitespace-nowrap">{fmtDateTime(n.sent_at)}</td>
                  <td><span className={cn('badge', STATUS[n.status]?.[1])}>{STATUS[n.status]?.[0] ?? n.status}</span>{n.error && (n.status === 'failed' || n.status === 'skipped') && <div className={cn('max-w-[260px] text-[13px]', n.status === 'failed' ? 'text-red-700' : 'text-ink-mute')}>{n.error}</div>}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-ink-mute">沒有資料</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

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
