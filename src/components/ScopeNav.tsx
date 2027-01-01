import Link from 'next/link';
import { DASH_SCOPES, type DashScope } from '@/services/analytics';
import { cn } from '@/lib/util';

/** 儀表板「呈現範圍」篩選：全部專區／督導區團報專區／分會籌備專區（前台影響力儀表板與後台總覽共用） */
export function ScopeNav({ scope, basePath, className }: { scope: DashScope; basePath: string; className?: string }) {
  return (
    <nav aria-label="儀表板範圍" className={cn('flex flex-wrap items-center gap-2', className)}>
      <span className="mr-1 text-[15px] font-bold text-ink-soft">呈現範圍</span>
      {DASH_SCOPES.map((o) => (
        <Link key={o.key} href={o.key === 'all' ? basePath : `${basePath}?scope=${o.key}`} scroll={false}
          aria-current={scope === o.key ? 'page' : undefined}
          className={cn('inline-flex min-h-[44px] items-center rounded-full border px-5 text-[16px] font-bold transition',
            scope === o.key ? 'border-forest bg-forest text-white shadow-sm' : 'border-line bg-white text-ink hover:border-forest hover:text-forest')}>
          {o.label}
        </Link>
      ))}
    </nav>
  );
}
