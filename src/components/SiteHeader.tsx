'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Building2, LogOut, Menu, X } from 'lucide-react';
import { api } from '@/lib/client';
import { Logo } from './Logo';
import { cn } from '@/lib/util';
import { STAGES, STAGE_META } from '@/lib/types';

const NAV = [
  { href: '/', label: '首頁' },
  { href: '/impact', label: '影響力儀表板' },
  { href: '/region', label: '督導區團報專區' },
  { href: '/branch', label: '分會籌備專區' },
  { href: '/admin', label: '管理後台' },
];

export interface BranchIdentity { code: string; name: string; region: string }

/** 登入中的分會身分：代碼、名稱、督導區＋登出（依螢幕寬度逐步精簡） */
function BranchBadge({ branch, onLogout, busy }: { branch: BranchIdentity; onLogout: () => void; busy: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-sprout/40 bg-sprout-50 py-1.5 pl-3 pr-1.5 md:pl-2"
      aria-label={`目前登入：${branch.code} ${branch.name}`}>
      <Link href="/branch" className="flex min-w-0 items-center gap-2.5" title={`目前登入：${branch.code} ${branch.name}`}>
        <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl bg-forest text-white md:grid"><Building2 className="h-5 w-5" /></span>
        <span className="min-w-0 leading-tight">
          <span className="flex min-w-0 items-baseline gap-1.5 text-[15px] font-bold text-ink lg:text-[16px]">
            <span className="shrink-0 font-mono text-[14px] text-gold-700">{branch.code}</span>
            <span className="truncate md:hidden lg:inline">{branch.name}</span>
          </span>
          {branch.region && <span className="hidden truncate text-[13px] text-ink-mute lg:block">{branch.region}</span>}
        </span>
      </Link>
      <button type="button" onClick={onLogout} disabled={busy} title="登出分會帳號" aria-label="登出分會帳號"
        className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-mute transition hover:bg-white hover:text-forest md:grid">
        <LogOut className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}

export function SiteHeader({ branch = null }: { branch?: BranchIdentity | null }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    await api('/api/v1/auth/branch', 'DELETE');
    setOpen(false); setBusy(false);
    router.push('/branch');
    router.refresh();
  }
  const isActive = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="container-page flex h-[72px] items-center justify-between">
        <Link href="/" aria-label="回到首頁" className="shrink-0"><Logo size={48} /></Link>
        <div className="mx-3 flex min-w-0 flex-1 justify-end lg:mx-4">{branch && <BranchBadge branch={branch} onLogout={logout} busy={busy} />}</div>
        <nav className="hidden shrink-0 items-center gap-0.5 lg:flex xl:gap-1" aria-label="主選單">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className={cn('whitespace-nowrap rounded-xl px-3 py-2.5 text-[16px] font-bold transition xl:px-4 xl:text-[17px]', isActive(n.href) ? 'bg-forest text-white' : 'text-ink hover:bg-forest-50 hover:text-forest')}>
              {n.label}
            </Link>
          ))}
        </nav>
        <button className="btn-ghost btn-sm lg:hidden" onClick={() => setOpen(!open)} aria-label="開啟選單" aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <nav className="border-t border-line bg-white lg:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
              className={cn('block border-b border-line px-6 py-4 text-[18px] font-bold', isActive(n.href) ? 'text-forest' : 'text-ink')}>
              {n.label}
            </Link>
          ))}
          {branch && (
            <button type="button" onClick={logout} disabled={busy} className="flex w-full items-center gap-2 px-6 py-4 text-left text-[18px] font-bold text-ink">
              <LogOut className="h-5 w-5" />登出 {branch.code} {branch.name}
            </button>
          )}
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="no-print mt-16 border-t border-line bg-forest text-white">
      <div className="container-page grid gap-6 py-10 sm:grid-cols-3">
        <div>
          <Logo size={44} light />
          <p className="mt-3 text-[15px] text-white/80">讓每一份善意，都被看見、被衡量、被延續。</p>
        </div>
        <div className="text-[15px] text-white/80">
          <div className="mb-2 font-bold text-gold">評估流程</div>
          {STAGES.map((s) => `${s} ${STAGE_META[s].short}`).join(' → ')}
        </div>
        <div className="text-[15px] text-white/80">
          <div className="mb-2 font-bold text-gold">個資保護</div>
          手機號碼以 HMAC-SHA256 雜湊串聯，畫面一律遮罩顯示。
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-[14px] text-white/60">© {new Date().getFullYear()} 綠色公益基金會 · SIA 社會影響力評估平台</div>
    </footer>
  );
}
