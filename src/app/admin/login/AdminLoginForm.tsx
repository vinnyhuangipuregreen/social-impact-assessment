'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { api } from '@/lib/client';

export function AdminLoginForm({ next, hint }: { next: string; hint: boolean }) {
  const router = useRouter();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="card p-8" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('');
      const r = await api('/api/v1/auth/admin', 'POST', { password: pw });
      setBusy(false);
      if (!r.ok) return setErr(r.error.message);
      router.push(next); router.refresh();
    }}>
      <h1 className="flex items-center gap-2 text-[24px]"><ShieldCheck className="text-sprout" />管理後台登入</h1>
      <label className="label mt-6" htmlFor="pw">管理密碼</label>
      <input id="pw" type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" autoFocus />
      {hint && <p className="hint">開發模式預設密碼：<b className="font-mono">sia-admin-2026</b>（正式環境請設定 ADMIN_PASSWORD）</p>}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn-primary mt-6 w-full" disabled={busy || !pw}>{busy ? '驗證中…' : '登入'}</button>
    </form>
  );
}
