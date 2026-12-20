'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Logo } from './Logo';
import { cn } from '@/lib/util';

const NAV = [
  { href: '/', label: '首頁' },
  { href: '/impact', label: '影響力儀表板' },
  { href: '/branch', label: '分會籌備專區' },
  { href: '/admin', label: '管理後台' },
];

export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="container-page flex h-[72px] items-center justify-between">
        <Link href="/" aria-label="回到首頁"><Logo size={48} /></Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="主選單">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className={cn('rounded-xl px-4 py-2.5 text-[17px] font-bold transition', isActive(n.href) ? 'bg-forest text-white' : 'text-ink hover:bg-forest-50 hover:text-forest')}>
              {n.label}
            </Link>
          ))}
        </nav>
        <button className="btn-ghost btn-sm md:hidden" onClick={() => setOpen(!open)} aria-label="開啟選單" aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <nav className="border-t border-line bg-white md:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
              className={cn('block border-b border-line px-6 py-4 text-[18px] font-bold', isActive(n.href) ? 'text-forest' : 'text-ink')}>
              {n.label}
            </Link>
          ))}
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
          T0 基線 → T1 活動當下 → T2 三個月 → T3 六個月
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
