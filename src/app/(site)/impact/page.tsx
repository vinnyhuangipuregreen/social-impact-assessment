import { BarChart3, Coins, PartyPopper, Users } from 'lucide-react';
import { getDashboard } from '@/services/analytics';
import { Card, Kpi, PageHeader } from '@/components/ui';
import { DimensionTrendChart, FunnelChart, MonthlyTrendChart, TypeImpactChart } from '@/components/Charts';
import { fmtMoney, fmtNum } from '@/lib/util';
import { STAGES, STAGE_META, stageCode } from '@/lib/types';
import { RegionTable } from '@/components/RegionTable';

export const dynamic = 'force-dynamic';
export const metadata = { title: '影響力公開儀表板' };

export default async function ImpactPage() {
  const d = await getDashboard();
  return (
    <div className="container-page py-10">
      <PageHeader eyebrow="PUBLIC IMPACT DASHBOARD" title="影響力公開儀表板"
        desc="以下為全體活動的彙總數據，不包含任何可識別個人的資料。SROI 為依目前參數估算之社會投資報酬率。" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi icon={<PartyPopper />} label="累計場次" value={`${fmtNum(d.kpi.events)} 場`} hint={`${d.kpi.activeBranches} 個分會、${d.org.activeRegions} 個督導區參與`} />
        <Kpi icon={<Users />} tone="sprout" label="有效參加人次" value={`${fmtNum(d.kpi.participants)} 人`} hint={`問卷總數 ${fmtNum(d.kpi.responses)} 份`} />
        <Kpi icon={<BarChart3 />} tone="sprout" label="問卷平均回收率" value={`${fmtNum(d.kpi.avgRate * 100)}%`} hint="T-1～T2 已開放階段平均" />
        <Kpi icon={<Coins />} tone="gold" label="SROI 社會投資報酬" value={`1 : ${d.kpi.sroi.toFixed(2)}`} hint={`預估社會價值 ${fmtMoney(d.kpi.totalValue)}`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="各階段問卷回收率" subtitle="T-1 以預估人數為分母；T0～T2 以 T-1 基線人數為分母">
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
              <thead><tr><th>向度</th>{STAGES.map((s) => <th key={s}>{stageCode(s)} {STAGE_META[s].short}</th>)}</tr></thead>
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
