'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Copy, LogOut, Printer } from 'lucide-react';
import { api } from '@/lib/client';

export function CopyButton({ text, label = '複製連結' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn-outline btn-sm"
      onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* ignore */ } }}>
      {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{done ? '已複製' : label}
    </button>
  );
}

export function LogoutButton({ endpoint, to }: { endpoint: string; to: string }) {
  const router = useRouter();
  return (
    <button type="button" className="btn-ghost btn-sm" onClick={async () => { await api(endpoint, 'DELETE'); router.push(to); router.refresh(); }}>
      <LogOut className="h-4 w-4" />登出
    </button>
  );
}

export function PrintButton() {
  return <button type="button" className="btn-primary" onClick={() => window.print()}><Printer className="h-5 w-5" />列印海報</button>;
}
