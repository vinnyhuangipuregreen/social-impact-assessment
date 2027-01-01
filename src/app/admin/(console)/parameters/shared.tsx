'use client';
import type { ReactNode } from 'react';
import { cn } from '@/lib/util';
import type { SroiIndicator } from '@/lib/sroi-config';

export const TREAT_TONE: Record<SroiIndicator['treatment'], string> = {
  value: 'bg-gold-50 text-[#7a5d0f] border-gold-100', score: 'bg-sprout-50 text-forest border-sprout/30', count: 'bg-canvas text-ink border-line',
  env: 'bg-[#e6f4ea] text-[#0B5D27] border-[#b7dfc3]', cost: 'bg-[#eef2ff] text-[#3730a3] border-[#c7d2fe]', control: 'bg-canvas text-ink-soft border-line',
  reference: 'bg-canvas text-ink-soft border-line', none: 'bg-white text-ink-mute border-line',
};
export function Chip({ children, tone, className }: { children: ReactNode; tone?: string; className?: string }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-bold', tone ?? 'bg-canvas text-ink-soft border-line', className)}>{children}</span>;
}
export function FieldErr({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-[13px] font-bold text-red-700">{msg}</p> : null;
}
/** 可留白的數字欄位：空白＝null（待補），不可當成 0 */
export function NullableNum({ value, onChange, placeholder, className, step, id }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; className?: string; step?: number; id?: string }) {
  return (
    <input id={id} type="number" step={step ?? 'any'} className={cn('input min-h-[42px]', className)} placeholder={placeholder ?? '待補'}
      value={value === null || value === undefined ? '' : value} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} />
  );
}
