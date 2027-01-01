'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Building2, LogOut, Menu, Network, X } from 'lucide-react';
import { api } from '@/lib/client';
import { Logo, WideLogo } from './Logo';
import { cn } from '@/lib/util';
import { STAGES, STAGE_META } from '@/lib/types';

const NAV = [
  { href: '/', label: '首頁' },
  { href: '/region', label: '督導區團報專區' },
  { href: '/branch', label: '分會籌備專區' },
  { href: '/admin', label: '管理後台' },
];

export interface BranchIdentity { code: string; name: string; region: string }
/** 登入中的督導區：代號、名稱、所屬區協會 */
export interface RegionIdentity { code: string; name: string; area: string }

type Kind = 'branch' | 'region';
const KIND: Record<Kind, { home: string; logoutUrl: string; label: string; Icon: typeof Building2 }> = {
  branch: { home: '/branch', logoutUrl: '/api/v1/auth/branch', label: '分會帳號', Icon: Building2 },
  region: { home: '/region', logoutUrl: '/api/v1/auth/region', label: '督導區帳號', Icon: Network },
};

/** 登入中的身分（分會或督導區）：代碼、名稱、上層單位＋登出（依螢幕寬度逐步精簡） */
function IdentityBadge({ kind, id, onLogout, busy }: { kind: Kind; id: { code: string; name: string; sub: string }; onLogout: () => void; busy: boolean }) {
  const { home, label, Icon } = KIND[kind];
  const branch = { ...id, region: id.sub };
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-2xl border border-sprout/40 bg-sprout-50 py-1.5 pl-3 pr-1.5 md:pl-2"
      aria-label={`目前登入：${branch.code} ${branch.name}`}>
      <Link href={home} className="flex min-w-0 items-center gap-2.5" title={`目前登入：${branch.code} ${branch.name}`}>
        <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl bg-forest text-white md:grid"><Icon className="h-5 w-5" /></span>
        <span className="min-w-0 leading-tight">
          <span className="flex min-w-0 items-baseline gap-1.5 text-[15px] font-bold text-ink lg:text-[16px]">
            <span className="shrink-0 font-mono text-[14px] text-gold-700">{branch.code}</span>
            <span className="truncate md:hidden lg:inline">{branch.name}</span>
          </span>
          {branch.region && <span className="hidden truncate text-[13px] text-ink-mute lg:block">{branch.region}</span>}
        </span>
      </Link>
      <button type="button" onClick={onLogout} disabled={busy} title={`登出${label}`} aria-label={`登出${label}`}
        className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-mute transition hover:bg-white hover:text-forest md:grid">
        <LogOut className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}

export function SiteHeader({ branch = null, region = null }: { branch?: BranchIdentity | null; region?: RegionIdentity | null }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function logout(kind: Kind) {
    setBusy(true);
    await api(KIND[kind].logoutUrl, 'DELETE');
    setOpen(false); setBusy(false);
    router.push(KIND[kind].home);
    router.refresh();
  }
  // 兩種身分都登入時，督導區團報專區顯示督導區、其他頁面顯示分會
  const shown: { kind: Kind; id: { code: string; name: string; sub: string } } | null =
    region && (!branch || path.startsWith('/region')) ? { kind: 'region', id: { code: region.code, name: region.name, sub: region.area } }
      : branch ? { kind: 'branch', id: { code: branch.code, name: branch.name, sub: branch.region } } : null;
  const logins = [
    ...(branch ? [{ kind: 'branch' as Kind, text: `${branch.code} ${branch.name}` }] : []),
    ...(region ? [{ kind: 'region' as Kind, text: `${region.code} ${region.name}` }] : []),
  ];
  const isActive = (h: string) => (h === '/' ? path === '/' : path.startsWith(h));
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
      <div className="container-page flex h-[72px] items-center justify-between">
        <Link href="/" aria-label="回到首頁" className="shrink-0"><WideLogo className="h-12 sm:h-14" /></Link>
        <div className="mx-3 flex min-w-0 flex-1 justify-end lg:mx-4">{shown && <IdentityBadge kind={shown.kind} id={shown.id} onLogout={() => logout(shown.kind)} busy={busy} />}</div>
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
          {logins.map((l) => (
            <button key={l.kind} type="button" onClick={() => logout(l.kind)} disabled={busy} className="flex w-full items-center gap-2 border-b border-line px-6 py-4 text-left text-[18px] font-bold text-ink last:border-b-0">
              <LogOut className="h-5 w-5" />登出 {l.text}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  // 首頁只保留版權列（Logo、評估流程、個資保護已在首頁內容呈現）
  const home = usePathname() === '/';
  return (
    <footer className={cn('no-print border-t border-line bg-forest text-white', home ? 'mt-0' : 'mt-16')}>
      {!home && <div className="container-page grid gap-6 py-10 sm:grid-cols-2 xl:grid-cols-[auto_auto_1fr] xl:gap-x-16">
        <div>
          <Logo size={56} light />
          <p className="mt-3 text-[15px] text-white/80">讓每一份善意，都被看見、被衡量、被延續。</p>
        </div>
        <div className="text-[15px] text-white/80">
          <div className="mb-2 font-bold text-gold">評估流程</div>
          {STAGES.map((s) => `${s} ${STAGE_META[s].short}`).join(' → ')}
        </div>
        <div className="text-[15px] text-white/80 xl:whitespace-nowrap">
          <div className="mb-2 font-bold text-gold">個資保護</div>
          手機號碼以 HMAC-SHA256 雜湊串聯，畫面一律遮罩顯示。
        </div>
      </div>}
      <div className={cn('py-4 text-center text-[14px] text-white/60', !home && 'border-t border-white/10')}>© {new Date().getFullYear()} 綠色公益基金會 · 永續影響力評估平台</div>
    </footer>
  );
}
