import { BarChart3, Coins, PartyPopper, Users } from 'lucide-react';
import Link from 'next/link';
import { DASH_SCOPES, asDashScope, getDashboard } from '@/services/analytics';
import { Card, Kpi, PageHeader } from '@/components/ui';
import { DimensionTrendChart, FunnelChart, MonthlyTrendChart, TypeImpactChart } from '@/components/Charts';
import { cn, fmtMoney, fmtNum, fmtPct } from '@/lib/util';
import { STAGES, STAGE_META } from '@/lib/types';
import { RegionTable } from '@/components/RegionTable';

export const dynamic = 'force-dynamic';
export const metadata = { title: '影響力公開儀表板' };

const SCOPE_DESC: Record<string, string> = {
  all: '以下為全體活動（分會活動＋督導區聯合活動）的彙總數據',
  region: '以下為督導區團報專區（督導區聯合活動）的彙總數據',
  branch: '以下為分會籌備專區（分會活動）的彙總數據',
};

export default async function ImpactPage({ searchParams }: { searchParams: { scope?: string } }) {
  const scope = asDashScope(searchParams.scope);
  const d = await getDashboard({ scope });
  return (
    <div className="container-page py-10">
      <PageHeader eyebrow="PUBLIC IMPACT DASHBOARD" title="影響力公開儀表板"
        desc={`${SCOPE_DESC[scope]}，不包含任何可識別個人的資料。SROI 為依目前參數估算之社會投資報酬率。`} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi icon={<PartyPopper />} label="累計場次" value={`${fmtNum(d.kpi.events)} 場`} hint={scope === 'region' ? `${d.org.activeRegions} 個督導區團報` : `${d.kpi.activeBranches} 個分會、${d.org.activeRegions} 個督導區參與`} />
        <Kpi icon={<Users />} tone="sprout" label="有效參加人次" value={`${fmtNum(d.kpi.participants)} 人`} hint={`問卷總數 ${fmtNum(d.kpi.responses)} 份`} />
        <Kpi icon={<BarChart3 />} tone="sprout" label="問卷平均回收率" value={fmtPct(d.kpi.avgRate)} hint="T0～T3 已開放階段平均" />
        <Kpi icon={<Coins />} tone="gold" label="SROI 社會投資報酬" value={`1 : ${d.kpi.sroi.toFixed(2)}`} hint={`預估社會價值 ${fmtMoney(d.kpi.totalValue)}`} />
      </div>
      <nav aria-label="儀表板範圍" className="mt-6 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-[15px] font-bold text-ink-soft">呈現範圍</span>
        {DASH_SCOPES.map((o) => (
          <Link key={o.key} href={o.key === 'all' ? '/impact' : `/impact?scope=${o.key}`} scroll={false}
            aria-current={scope === o.key ? 'page' : undefined}
            className={cn('inline-flex min-h-[44px] items-center rounded-full border px-5 text-[16px] font-bold transition',
              scope === o.key ? 'border-forest bg-forest text-white shadow-sm' : 'border-line bg-white text-ink hover:border-forest hover:text-forest')}>
            {o.label}
          </Link>
        ))}
      </nav>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <Card title="各階段問卷回收率" subtitle="T0 以預估人數為分母；T1～T3 以 T0 基線人數為分母">
          <FunnelChart data={d.funnel} />
        </Card>
        <Card title="不同活動類型的社會價值" subtitle="長條為淨社會價值（萬元），標籤為 SROI 倍數">
          <TypeImpactChart data={d.byType} />
        </Card>
        <Card title="五大影響力向度：各階段平均分數" subtitle="量表 1–5 分，觀察活動後改變是否延續" className="lg:col-span-2">
          <DimensionTrendChart data={d.dimTrend} />
          <details className="mt-3 text-[15px]">
            <summary className="cursor-pointer font-bold text-forest">以表格檢視</summary>
            <div className="mt-2 overflow-x-auto"><table className="table-base min-w-[420px]">
              <thead><tr><th>向度</th>{STAGES.map((s) => <th key={s}>{s} {STAGE_META[s].short}</th>)}</tr></thead>
              <tbody>{d.dimTrend.map((r) => (
                <tr key={r.dimension}><td className="font-bold">{r.dimension}</td><td>{r.T0.toFixed(2)}</td><td>{r.T1.toFixed(2)}</td><td>{r.T2.toFixed(2)}</td><td>{r.T3.toFixed(2)}</td></tr>
              ))}</tbody>
            </table></div>
          </details>
        </Card>
        <Card title="督導區參與概況" subtitle={`全台 ${d.org.regions} 個督導區、${fmtNum(d.org.branches)} 個分會；以下為已辦理活動的督導區`} className="lg:col-span-2">
          <RegionTable rows={d.byRegion} />
        </Card>
        <Card title="月度問卷回收趨勢" subtitle="近 12 個月各階段回收份數" className="lg:col-span-2">
          <MonthlyTrendChart data={d.monthly} />
        </Card>
      </div>
    </div>
  );
}
