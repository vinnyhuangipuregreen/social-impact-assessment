'use client';
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import type { Stage } from '@/lib/types';
import { STAGE_META } from '@/lib/types';
import { fmtPct } from '@/lib/util';

/** 階段為時間序（有順序），使用單一綠色系由淺到深的有序色階（已通過色盲/對比驗證） */
export const STAGE_COLORS: Record<Stage, string> = { T0: '#8CC63F', T1: '#4F9A12', T2: '#2A7A22', T3: '#0B5D27' };
const AXIS = { fontSize: 14, fill: '#4A5750' };
const GRID = '#E7ECE8';
const tooltipStyle = { borderRadius: 12, border: '1px solid #DCE4DE', fontSize: 15, boxShadow: '0 4px 16px rgba(11,93,39,.08)' };
const legendStyle = { fontSize: 15, paddingTop: 8 };

export function FunnelChart({ data }: { data: { stage: Stage; count: number; eligible: number; rate: number }[] }) {
  const rows = data.map((d) => ({ ...d, name: STAGE_META[d.stage].label, pct: Math.min(100, d.rate * 100), label: fmtPct(d.rate) }));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 56, top: 4, bottom: 4 }} barCategoryGap={10}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" domain={[0, 100]} tick={AXIS} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={AXIS} width={140} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: '#F1F8E6' }} contentStyle={tooltipStyle}
          formatter={(_v, _n, p) => [`${p.payload.label}（${p.payload.count} / ${p.payload.eligible}）`, '回收率']} />
        <Bar dataKey="pct" radius={[0, 4, 4, 0]} maxBarSize={34}>
          {rows.map((r) => <Cell key={r.stage} fill={STAGE_COLORS[r.stage]} />)}
          <LabelList dataKey="label" position="right" style={{ fill: '#1E2923', fontSize: 15, fontWeight: 700 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TypeImpactChart({ data }: { data: { type: string; value: number; ratio: number; participants: number }[] }) {
  const rows = data.map((d) => ({ ...d, wan: Math.round(d.value / 1000) / 10 }));
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={rows} margin={{ left: 0, right: 8, top: 24, bottom: 4 }} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="type" tick={AXIS} axisLine={{ stroke: '#DCE4DE' }} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => `${v} 萬`} width={56} />
        <Tooltip cursor={{ fill: '#F1F8E6' }} contentStyle={tooltipStyle}
          formatter={(_v, _n, p) => [`NT$ ${p.payload.wan} 萬 · SROI ${p.payload.ratio.toFixed(2)} · ${p.payload.participants} 人`, '社會價值']} />
        <Bar dataKey="wan" fill="#0B5D27" radius={[4, 4, 0, 0]} maxBarSize={56}>
          <LabelList dataKey="ratio" position="top" formatter={(v: number) => `×${v.toFixed(2)}`} style={{ fill: '#4A5750', fontSize: 14, fontWeight: 700 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MonthlyTrendChart({ data }: { data: { month: string; T0: number; T1: number; T2: number; T3: number }[] }) {
  const rows = data.map((d) => ({ ...d, label: `${Number(d.month.slice(5))}月` }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <LineChart data={rows} margin={{ left: 0, right: 12, top: 8, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" tick={AXIS} axisLine={{ stroke: '#DCE4DE' }} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} width={36} />
        <Tooltip contentStyle={tooltipStyle} labelFormatter={(_l, p) => p?.[0]?.payload?.month ?? ''} />
        <Legend wrapperStyle={legendStyle} iconType="plainline" />
        {(['T0', 'T1', 'T2', 'T3'] as Stage[]).map((s) => (
          <Line key={s} type="linear" dataKey={s} name={STAGE_META[s].label} stroke={STAGE_COLORS[s]} strokeWidth={2}
            dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 6 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DimensionTrendChart({ data }: { data: { dimension: string; T0: number; T1: number; T2: number; T3: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 4 }} barGap={2} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="dimension" tick={AXIS} axisLine={{ stroke: '#DCE4DE' }} tickLine={false} />
        <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={AXIS} axisLine={false} tickLine={false} width={28} />
        <Tooltip cursor={{ fill: '#F1F8E6' }} contentStyle={tooltipStyle} formatter={(v: number, n) => [`${v.toFixed(2)} 分`, n]} />
        <Legend wrapperStyle={legendStyle} />
        {(['T0', 'T1', 'T2', 'T3'] as Stage[]).map((s) => (
          <Bar key={s} dataKey={s} name={STAGE_META[s].short} fill={STAGE_COLORS[s]} radius={[4, 4, 0, 0]} maxBarSize={22} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SroiDimChart({ data }: { data: { label: string; net: number }[] }) {
  const rows = data.map((d) => ({ ...d, wan: Math.round(d.net / 1000) / 10 }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 64, top: 4, bottom: 4 }} barCategoryGap={8}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => `${v} 萬`} />
        <YAxis type="category" dataKey="label" tick={AXIS} width={92} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: '#FAF5E8' }} contentStyle={tooltipStyle} formatter={(v: number) => [`NT$ ${v} 萬`, '淨社會價值']} />
        <Bar dataKey="wan" fill="#0B5D27" radius={[0, 4, 4, 0]} maxBarSize={28}>
          <LabelList dataKey="wan" position="right" formatter={(v: number) => `${v} 萬`} style={{ fill: '#1E2923', fontSize: 14, fontWeight: 700 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
