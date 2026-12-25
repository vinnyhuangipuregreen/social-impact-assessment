import type { ReactNode } from 'react';
import { cn } from '@/lib/util';
import { PHASE_LABEL, STAGE_META, type EventPhase, type Stage } from '@/lib/types';
import type { LockState } from '@/lib/timelock';

export function Card({ children, className, title, action, subtitle }: { children: ReactNode; className?: string; title?: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cn('card p-5 sm:p-6', className)}>
      {(title || action) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-[19px] font-bold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[15px] text-ink-mute">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** wideDesc：說明文字不限制寬度（畫面夠寬時不斷行，窄螢幕仍會自動換行） */
export function PageHeader({ title, desc, action, eyebrow, wideDesc }: { title: ReactNode; desc?: ReactNode; action?: ReactNode; eyebrow?: ReactNode; wideDesc?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className={wideDesc ? 'min-w-0 flex-1' : undefined}>
        {eyebrow && <div className="mb-1 text-[14px] font-bold tracking-[0.2em] text-gold-700">{eyebrow}</div>}
        <h1 className="text-[26px] sm:text-[30px]">{title}</h1>
        {desc && <p className={wideDesc ? 'mt-1 text-ink-soft' : 'mt-1 max-w-3xl text-ink-soft'}>{desc}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Kpi({ label, value, hint, icon, tone = 'forest' }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: 'forest' | 'sprout' | 'gold' }) {
  const tones = { forest: 'bg-forest-50 text-forest', sprout: 'bg-sprout-50 text-sprout-700', gold: 'bg-gold-50 text-gold-700' };
  return (
    <div className="card flex flex-col items-start gap-2 p-4 sm:flex-row sm:gap-4 sm:p-5">
      {icon && <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12', tones[tone])}>{icon}</div>}
      <div className="min-w-0">
        <div className="text-[14px] font-bold text-ink-soft sm:text-[15px]">{label}</div>
        <div className="mt-0.5 text-[22px] font-black leading-tight text-ink sm:text-[28px]">{value}</div>
        {hint && <div className="mt-0.5 text-[13px] text-ink-mute sm:text-[14px]">{hint}</div>}
      </div>
    </div>
  );
}

export function Progress({ value, max, tone = 'sprout', showLabel = true }: { value: number; max: number; tone?: 'sprout' | 'forest' | 'gold'; showLabel?: boolean }) {
  const p = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const bg = { sprout: 'bg-sprout', forest: 'bg-forest', gold: 'bg-gold' }[tone];
  return (
    <div className="flex items-center gap-2">
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn('h-full rounded-full transition-all', bg)} style={{ width: `${p}%` }} />
      </div>
      {showLabel && <span className="w-12 text-right text-[14px] font-bold tabular-nums text-ink-soft">{p}%</span>}
    </div>
  );
}

const PHASE_TONE: Record<EventPhase, string> = {
  preparing: 'bg-gold-50 text-gold-700 ring-1 ring-gold-100',
  live: 'bg-sprout-50 text-sprout-700 ring-1 ring-sprout-100',
  followup3: 'bg-forest-50 text-forest ring-1 ring-forest-100',
  followup6: 'bg-forest-50 text-forest ring-1 ring-forest-100',
  closed: 'bg-gray-100 text-ink-soft ring-1 ring-gray-200',
};

export function PhaseBadge({ phase }: { phase: EventPhase }) {
  return <span className={cn('badge', PHASE_TONE[phase])}>{PHASE_LABEL[phase]}</span>;
}

export function LockBadge({ state }: { state: LockState }) {
  const m = { open: ['開放中', 'bg-sprout-50 text-sprout-700'], locked: ['未解鎖', 'bg-gold-50 text-gold-700'], closed: ['已截止', 'bg-gray-100 text-ink-mute'] }[state];
  return <span className={cn('badge', m[1])}>{m[0]}</span>;
}

export function StageChip({ stage, active = true }: { stage: Stage; active?: boolean }) {
  return (
    <span className={cn('inline-flex h-8 min-w-[2.5rem] items-center justify-center rounded-lg px-2 text-[15px] font-black',
      active ? 'bg-forest text-white' : 'bg-line text-ink-mute')} title={STAGE_META[stage].label}>{stage}</span>
  );
}

export function Empty({ title, desc, action }: { title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-line bg-white px-6 py-12 text-center">
      <div className="text-[19px] font-bold text-ink">{title}</div>
      {desc && <p className="mx-auto mt-1 max-w-md text-ink-mute">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'ok' | 'error' }) {
  const t = {
    info: 'border-forest-100 bg-forest-50 text-forest-900',
    warn: 'border-gold-100 bg-gold-50 text-[#6B5314]',
    ok: 'border-sprout-100 bg-sprout-50 text-[#2F5203]',
    error: 'border-red-200 bg-red-50 text-red-800',
  }[tone];
  return <div className={cn('rounded-xl border px-4 py-3 text-[16px]', t)}>{children}</div>;
}
