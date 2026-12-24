'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, KeyRound, LogIn } from 'lucide-react';
import { api } from '@/lib/client';
import { Notice } from '@/components/ui';

export function BranchLogin({ demo }: { demo: { code: string; name: string; region: string; pin: string | null }[] | null }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<{ code: string; name: string; region: string; loginEnabled: boolean } | null | 'none'>(null);

  // 輸入分會代碼即時確認分會名稱與督導區
  useEffect(() => {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z]\d{3}$/.test(c)) { setFound(null); return; }
    let alive = true;
    const t = setTimeout(async () => {
      const r = await api<{ code: string; name: string; region: string; loginEnabled: boolean }>(`/api/v1/public/branches?code=${c}`);
      if (alive) setFound(r.ok ? r.data : 'none');
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [code]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    const r = await api('/api/v1/auth/branch', 'POST', { code: code.trim().toUpperCase(), pin: pin.trim() });
    setBusy(false);
    if (!r.ok) return setErr(r.error.message);
    router.refresh();
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-[1.1fr_1fr]">
      <form onSubmit={submit} className="card p-6 sm:p-8" noValidate>
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-forest-50 text-forest"><KeyRound /></div>
          <div>
            <h2 className="text-[22px]">分會登入</h2>
            <p className="text-[15px] text-ink-mute">以分會代碼登入，會長交接也不會中斷資料</p>
          </div>
        </div>
        <label className="label" htmlFor="code">分會代碼</label>
        <input id="code" className="input font-mono uppercase tracking-widest" placeholder="例如 A101" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="username" />
        {found && found !== 'none' && (
          <div className="mt-2 flex items-start gap-2 rounded-xl bg-forest-50 px-4 py-3 text-forest">
            <Building2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div><b>{found.code} {found.name}</b><div className="text-[15px] text-ink-soft">督導區：{found.region}</div>
              {!found.loginEnabled && <div className="text-[15px] font-bold text-gold-700">此分會尚未開通登入，請聯繫總會核發驗證碼</div>}</div>
          </div>
        )}
        {found === 'none' && <p className="err">查無此分會代碼，請確認後再輸入</p>}
        <label className="label mt-4" htmlFor="pin">6 位數驗證碼</label>
        <input id="pin" className="input tracking-[0.4em]" inputMode="numeric" maxLength={6} placeholder="••••••" value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoComplete="current-password" />
        <p className="hint">分會代碼為英文字母加 3 位數字（如 A101）。驗證碼由總會核發，交接時可請管理員重設。</p>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn-primary mt-6 w-full" disabled={busy || !code || pin.length !== 6}><LogIn className="h-5 w-5" />{busy ? '登入中…' : '登入籌備專區'}</button>
      </form>
      <div className="space-y-4">
        <Notice>登入後可以：申請新活動、一鍵產生 T-1～T2 問卷連結、下載現場 QR Code、即時查看回收進度。</Notice>
        {demo && demo.length > 0 && (
          <div className="card p-5">
            <div className="mb-2 font-bold text-gold-700">示範已開通帳號（點選帶入）</div>
            <ul className="divide-y divide-line">
              {demo.map((d) => (
                <li key={d.code}>
                  <button type="button" className="flex w-full items-center justify-between py-2.5 text-left hover:text-forest" onClick={() => { setCode(d.code); setPin(d.pin ?? ''); }}>
                    <span><b className="font-mono">{d.code}</b> {d.name}<span className="ml-1 text-[14px] text-ink-mute">（{d.region}）</span></span>{d.pin ? <span className="font-mono text-[15px] text-ink-mute">{d.pin}</span> : <span className="text-[14px] text-ink-mute">驗證碼由總會核發</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
