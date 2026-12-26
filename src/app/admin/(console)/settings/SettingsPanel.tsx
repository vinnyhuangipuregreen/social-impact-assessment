'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Mail, PlugZap, RotateCcw, Save } from 'lucide-react';
import { api } from '@/lib/client';
import { cn, fmtDateTime } from '@/lib/util';

type Flex = { altText: string; contents: { header: { contents: { text: string }[] }; body: { contents: { text: string }[] }; footer: { contents: { action: { label: string; uri: string } }[] } } };


export function SettingsPanel({ settings, flex, origin, lineStats, mail, lineGuide }: {
  settings: Record<string, string>; flex: Flex | null; origin: string; lineGuide: { custom: boolean; updatedAt: string };
  lineStats: { total: number; valid: number; invalid: number; none: number };
  mail: { configured: boolean; sender: string };
}) {
  const router = useRouter();
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState('');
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

  async function mailTest(audience: 'branch' | 'region') {
    setBusy(`mail-${audience}`);
    const sv = await api('/api/v1/admin/settings', 'PUT', s);
    if (!sv.ok) { setBusy(''); setMsg({ ok: false, text: sv.error.message }); return; }
    const r = await api<{ sent: boolean; to: string; error?: string }>('/api/v1/admin/mail-test', 'POST', { audience });
    setBusy('');
    setMsg(r.ok ? { ok: r.data.sent, text: r.data.sent ? `測試信已寄出至 ${r.data.to}，請到信箱確認（也請看看垃圾郵件匣）` : `寄信失敗：${r.data.error}` } : { ok: false, text: r.error.message });
  }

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

      <MailSection title="Email 通知（分會登入核發碼）" prefix="" who="分會" example="A101@blia.org.tw"
        desc="在「分會帳號管理」核發或重設分會核發碼（含批次發送）時，系統會自動寄出通知信。寄件帳號與應用程式密碼放在 deploy\sia-mail.env，部署時同步到 Vercel 加密環境變數。"
        s={s} set={set} mail={mail} busy={busy} onSave={save} onTest={() => mailTest('branch')} />
      <MailSection title="Email 通知（督導區登入核發碼）" prefix="region_" who="督導區" example="SZ001@blia.org.tw"
        desc="在「督導區帳號管理」核發或重設督導區核發碼（含批次發送）時，系統會自動寄出通知信。寄件帳號與分會共用。"
        s={s} set={set} mail={mail} busy={busy} onSave={save} onTest={() => mailTest('region')} />
      <LineGuideSection info={lineGuide} onMsg={setMsg} />
    </div>
  );
}

/** 問卷完成頁的「官方 LINE 設定」圖片：上傳更新、恢復預設 */
function LineGuideSection({ info, onMsg }: { info: { custom: boolean; updatedAt: string }; onMsg: (m: { ok: boolean; text: string }) => void }) {
  const router = useRouter();
  const [state, setState] = useState(info);
  const [ver, setVer] = useState(() => info.updatedAt || 'default');
  const [busy, setBusy] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return onMsg({ ok: false, text: '圖片只接受 JPG、PNG 或 WebP' });
    if (file.size > 3 * 1024 * 1024) return onMsg({ ok: false, text: '圖片需在 3 MB 以內' });
    setBusy('up');
    const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
    const r = await api<{ custom: boolean; updatedAt: string }>('/api/v1/admin/line-guide', 'PUT', { image: dataUrl });
    setBusy('');
    if (!r.ok) return onMsg({ ok: false, text: r.error.message });
    setState(r.data); setVer(r.data.updatedAt || String(Date.now()));
    onMsg({ ok: true, text: '官方 LINE 設定圖片已更新，問卷完成頁約 5 分鐘內會換成新圖片' }); router.refresh();
  }
  async function reset() {
    if (!window.confirm('確定要恢復成預設的官方 LINE 設定圖片嗎？')) return;
    setBusy('reset');
    const r = await api<{ custom: boolean; updatedAt: string }>('/api/v1/admin/line-guide', 'DELETE');
    setBusy('');
    if (!r.ok) return onMsg({ ok: false, text: r.error.message });
    setState(r.data); setVer(`default-${Date.now()}`);
    onMsg({ ok: true, text: '已恢復預設圖片' }); router.refresh();
  }

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-1 flex items-center gap-2 text-[19px]"><ImagePlus className="h-5 w-5 text-forest" />問卷完成頁：官方 LINE 設定圖片</h2>
      <p className="mb-4 text-[15px] text-ink-mute">參加者填完 T0～T3 任一份問卷後，完成畫面下方會顯示這張圖片，提醒加入官方 LINE 好友並保持通知開啟。</p>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="rounded-2xl border border-line bg-paper p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/v1/public/line-guide?v=${encodeURIComponent(ver)}`} alt="目前的官方 LINE 設定圖片" className="mx-auto h-auto max-h-[520px] w-auto max-w-full rounded-xl" />
        </div>
        <div className="space-y-3 text-[15px]">
          <p><span className="font-bold">目前使用：</span>{state.custom ? '後台上傳的圖片' : '預設圖片（官方LINE設定.png）'}</p>
          {state.custom && state.updatedAt && <p className="text-ink-mute">更新時間：{fmtDateTime(state.updatedAt)}</p>}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
          <button type="button" className="btn-outline w-full" disabled={!!busy} onClick={() => fileRef.current?.click()}>
            <ImagePlus className="h-4 w-4" />{busy === 'up' ? '上傳中…' : '上傳新圖片'}</button>
          {state.custom && <button type="button" className="btn-ghost w-full" disabled={!!busy} onClick={reset}>
            <RotateCcw className="h-4 w-4" />{busy === 'reset' ? '處理中…' : '恢復預設圖片'}</button>}
          <p className="hint">JPG、PNG 或 WebP，3 MB 以內。建議寬度 1000 像素以上，手機上也看得清楚。</p>
        </div>
      </div>
    </section>
  );
}

/** Email 通知設定區塊（分會、督導區各一組；設定鍵以 prefix 區分） */
function MailSection({ title, desc, prefix, who, example, s, set, mail, busy, onSave, onTest }: {
  title: string; desc: string; prefix: '' | 'region_'; who: string; example: string;
  s: Record<string, string>; set: (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  mail: { configured: boolean; sender: string }; busy: string; onSave: () => void; onTest: () => void;
}) {
  const k = (name: string) => `${prefix}${name}`;
  const id = (name: string) => `${prefix || 'branch_'}${name}`;
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-1 flex items-center gap-2 text-[19px]"><Mail className="h-5 w-5 text-forest" />{title}</h2>
      <p className="mb-4 text-[15px] text-ink-mute">{desc}</p>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[15px]">
        <span className="text-ink-soft">寄件帳號：</span>
        {mail.configured
          ? <span className="badge bg-sprout-50 text-sprout-700">已設定 {mail.sender}</span>
          : <span className="badge bg-red-50 text-red-700">尚未設定（請在 deploy\sia-mail.env 填入並重新部署）</span>}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label" htmlFor={id('mail-mode')}>寄送模式</label>
          <select id={id('mail-mode')} className="input" value={s[k('mail_test_mode')] ?? 'true'} onChange={set(k('mail_test_mode'))}>
            <option value="true">測試模式（一律寄到測試收件者，主旨加【測試】）</option>
            <option value="false">正式模式（寄到各{who}信箱）</option>
          </select></div>
        <div><label className="label" htmlFor={id('mail-to')}>測試收件者</label>
          <input id={id('mail-to')} type="email" className="input" value={s[k('mail_test_to')] ?? ''} onChange={set(k('mail_test_to'))} placeholder="name@example.com" /></div>
        <div><label className="label" htmlFor={id('mail-from')}>寄件者名稱</label>
          <input id={id('mail-from')} className="input" value={s[k('mail_from_name')] ?? ''} onChange={set(k('mail_from_name'))} maxLength={40} /></div>
      </div>
      {s[k('mail_test_mode')] === 'false' && <p className="mt-3 rounded-xl bg-gold-50 px-4 py-2.5 text-[15px] font-bold text-[#6B5314]">正式模式：核發碼會直接寄到{who}信箱（例如 {example}），請確認{who}信箱資料正確。</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn-primary" onClick={onSave} disabled={!!busy}><Save className="h-5 w-5" />儲存設定</button>
        <button className="btn-outline" onClick={onTest} disabled={!!busy || !mail.configured}><Mail className="h-5 w-5" />{busy === `mail-${prefix ? 'region' : 'branch'}` ? '寄送中…' : '寄送測試信'}</button>
      </div>
    </section>
  );
}
