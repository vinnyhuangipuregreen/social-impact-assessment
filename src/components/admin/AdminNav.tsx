'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { BellRing, Building2, CalendarDays, CalendarRange, ClipboardList, Home, Landmark, LayoutDashboard, LogOut, Menu, Network, SlidersHorizontal, CalendarClock, Send, Settings2, X } from 'lucide-react';
import { Logo, WideLogo } from '@/components/Logo';
import { api } from '@/lib/client';
import { cn } from '@/lib/util';

const NAV = [
  { href: '/admin', label: '總覽 Dashboard', icon: LayoutDashboard },
  { href: '/admin/region-events', label: '督導區活動管理', icon: CalendarRange },
  { href: '/admin/events', label: '分會活動管理', icon: CalendarDays },
  { href: '/admin/templates', label: '問卷模板庫', icon: ClipboardList },
  { href: '/admin/organization', label: '督導區帳號管理', icon: Network },
  { href: '/admin/branches', label: '分會帳號管理', icon: Building2 },
  { href: '/admin/groups', label: '團體管理', icon: Landmark },
  { href: '/admin/lifecycle', label: '問卷週期設定', icon: CalendarClock },
  { href: '/admin/parameters', label: 'SROI 參數中心', icon: SlidersHorizontal },
  { href: '/admin/notifications', label: '推播發送排程', icon: Send },
  { href: '/admin/settings', label: '推播系統設定', icon: BellRing },
  { href: '/admin/config', label: '參數設定', icon: Settings2 },
];

export function AdminNav({ dbMode }: { dbMode: string }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const active = (h: string) => (h === '/admin' ? path === '/admin' : path.startsWith(h));
  const links = (
    <nav className="space-y-1 p-3">
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} onClick={() => setOpen(false)}
          className={cn('flex items-center gap-3 rounded-xl px-4 py-3 text-[16px] font-bold transition', active(href) ? 'bg-white text-forest' : 'text-white/85 hover:bg-white/10')}>
          <Icon className="h-5 w-5" />{label}
        </Link>
      ))}
      <div className="my-3 border-t border-white/15" />
      <Link href="/" className="flex items-center gap-3 rounded-xl px-4 py-3 text-[16px] font-bold text-white/70 hover:bg-white/10"><Home className="h-5 w-5" />回到前台</Link>
      <button onClick={async () => { await api('/api/v1/auth/admin', 'DELETE'); router.push('/admin/login'); router.refresh(); }}
        className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-[16px] font-bold text-white/70 hover:bg-white/10"><LogOut className="h-5 w-5" />登出</button>
    </nav>
  );
  return (
    <>
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-forest lg:flex">
        <div className="m-3 rounded-xl bg-white px-3 py-3"><WideLogo className="mx-auto h-auto w-full" /></div>
        <div className="flex-1 overflow-y-auto">{links}</div>
        <div className="p-4 text-[13px] text-white/60">資料庫：{dbMode === 'turso' ? 'Turso 雲端' : '本機 SQLite（Mock）'}</div>
      </aside>
      <div className="no-print sticky top-0 z-30 flex h-16 items-center justify-between bg-forest px-4 lg:hidden">
        <Logo size={36} light />
        <button className="text-white" onClick={() => setOpen(!open)} aria-label="選單">{open ? <X /> : <Menu />}</button>
      </div>
      {open && <div className="no-print fixed inset-x-0 top-16 z-30 bg-forest lg:hidden">{links}</div>}
    </>
  );
}
