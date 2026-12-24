import { fmtMoney, fmtNum } from '@/lib/util';

export function RegionTable({ rows }: { rows: { region: string; branches: number; events: number; participants: number; value: number; ratio: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.participants));
  return (
    <div className="rtable-wrap -mx-5 overflow-x-auto sm:-mx-6">
      <table className="table-base rtable min-w-[640px]">
        <thead><tr><th>督導區</th><th className="text-right">參與分會</th><th className="text-right">場次</th><th>參加人次（T-1）</th><th className="text-right">社會價值</th><th className="text-right">SROI</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.region}>
              <td className="font-bold">{r.region}</td>
              <td className="text-right tabular-nums">{r.branches}</td>
              <td className="text-right tabular-nums">{r.events}</td>
              <td>
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-28 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-forest" style={{ width: `${(r.participants / max) * 100}%` }} /></div>
                  <span className="tabular-nums">{fmtNum(r.participants)}</span>
                </div>
              </td>
              <td className="text-right tabular-nums">{fmtMoney(r.value)}</td>
              <td className="text-right font-bold tabular-nums">{r.ratio ? r.ratio.toFixed(2) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
