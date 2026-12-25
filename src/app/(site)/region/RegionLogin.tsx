'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LogIn } from 'lucide-react';
import { api } from '@/lib/client';
import { Notice } from '@/components/ui';

/** 督導區登入：督導區代號＋6 位數核發碼（版面同分會登入） */
export function RegionLogin() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    const r = await api('/api/v1/auth/region', 'POST', { code: code.trim().toUpperCase(), pin: pin.trim() });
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
            <h2 className="text-[22px]">督導區登入</h2>
            <p className="text-[15px] text-ink-mute">以督導區代號登入，辦理督導區活動團報</p>
          </div>
        </div>
        <label className="label" htmlFor="code">督導區代號</label>
        <input id="code" className="input font-mono uppercase tracking-widest" placeholder="例如 SZ001" maxLength={5} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="username" />
        <label className="label mt-4" htmlFor="pin">6 位數核發碼</label>
        <input id="pin" className="input tracking-[0.4em]" inputMode="numeric" maxLength={6} placeholder="••••••" value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} autoComplete="current-password" />
        <p className="hint">督導區代號為 SZ 加 3 位數字（如 SZ001）。核發碼由總會提供，如需重設請聯繫總會。</p>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn-primary mt-6 w-full" disabled={busy || !code || pin.length !== 6}><LogIn className="h-5 w-5" />{busy ? '登入中…' : '登入團報專區'}</button>
      </form>
      <div className="space-y-4">
        <Notice>登入後可以：查看目前開放團報的督導區活動、填寫或上傳團報名單，團報期間內可隨時回來修改。</Notice>
      </div>
    </div>
  );
}
