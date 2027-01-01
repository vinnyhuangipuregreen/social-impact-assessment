import { STAGES, STAGE_META } from '@/lib/types';

type Row = { dimension: string; T0: number; T1: number; T2: number; T3: number };

/** 五大向度各階段平均分數：可展開的表格檢視（前台影響力儀表板與後台總覽共用） */
export function DimTrendTable({ rows }: { rows: Row[] }) {
  return (
    <details className="mt-3 text-[15px]">
      <summary className="cursor-pointer font-bold text-forest">以表格檢視</summary>
      <div className="mt-2 overflow-x-auto"><table className="table-base min-w-[420px]">
        <thead><tr><th>向度</th>{STAGES.map((s) => <th key={s}>{s} {STAGE_META[s].short}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.dimension}><td className="font-bold">{r.dimension}</td>{STAGES.map((s) => <td key={s}>{r[s].toFixed(2)}</td>)}</tr>
        ))}</tbody>
      </table></div>
    </details>
  );
}
