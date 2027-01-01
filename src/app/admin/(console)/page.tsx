import Link from 'next/link';
import { BarChart3, Coins, FileSpreadsheet, FileText, PartyPopper, Users } from 'lucide-react';
import { asDashScope, getDashboard } from '@/services/analytics';
import { ScopeNav } from '@/components/ScopeNav';
import { notificationStats } from '@/services/notifications';
import { Card, Kpi, Notice, PageHeader, PhaseBadge } from '@/components/ui';
import { DimensionTrendChart, FunnelChart, MonthlyTrendChart, SroiDimChart, TypeImpactChart } from '@/components/Charts';
import { fmtDate, fmtMoney, fmtNum, fmtPct } from '@/lib/util';
import { RegionTable } from '@/components/RegionTable';
import { DimTrendTable } from '@/components/DimTrendTable';
import { StageCards } from '@/components/StageCards';

export const metadata = { title: '總覽 Dashboard' };

export default async function AdminDashboard({ searchParams }: { searchParams: { scope?: string } }) {
  const scope = asDashScope(searchParams.scope);
  const q = scope === 'all' ? '' : `&scope=${scope}`;
  const [d, n] = await Promise.all([getDashboard({ scope }), notificationStats()]);
  return (
    <>
      <PageHeader eyebrow="ADMIN CONSOLE" title="影響力總覽" desc={`SROI 依目前參數即時計算；${d.params.note}`}
        action={<>
          <a href={`/api/v1/admin/export?kind=all&format=xlsx${q}`} className="btn-primary btn-sm"><FileSpreadsheet className="h-4 w-4" />匯出 Excel</a>
          <a href={`/api/v1/admin/export?kind=all&format=csv${q}`} className="btn-outline btn-sm"><FileText className="h-4 w-4" />匯出 CSV</a>
        </>} />
      {n.due > 0 && <div className="mb-6"><Notice tone="warn">有 <b>{n.due}</b> 則推播已到期待發送。<Link href="/admin/notifications" className="ml-2 font-bold underline">前往排程中心</Link></Notice></div>}
      <ScopeNav scope={scope} basePath="/admin" className="mb-5" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi icon={<PartyPopper />} label="累計場次" value={`${fmtNum(d.kpi.events)} 場`} hint={scope === 'region' ? `${d.org.activeRegions} 個督導區團報` : `${d.kpi.activeBranches}／${fmtNum(d.org.branches)} 個分會參與`} />
        <Kpi icon={<Users />} tone="sprout" label="有效參加人次" value={`${fmtNum(d.kpi.participants)} 人`} hint={`總問卷 ${fmtNum(d.kpi.responses)} 份`} />
        <Kpi icon={<BarChart3 />} tone="sprout" label="平均回收率（T0～T3）" value={`${fmtNum(d.kpi.avgRate * 100, 1)}%`}
          hint={d.funnel.map((f) => `${f.stage} ${fmtPct(f.rate)}`).join(' · ')} />
        <Kpi icon={<Coins />} tone="gold" label="SROI 倍數" value={`1 : ${d.kpi.sroi.toFixed(2)}`}
          hint={`價值 ${fmtMoney(d.kpi.totalValue)} ／ 投入 ${fmtMoney(d.kpi.totalInvestment)}`} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="各階段回收漏斗"><FunnelChart data={d.funnel} /></Card>
        <Card title="活動類型影響力" subtitle="淨社會價值（萬元）與 SROI 倍數"><TypeImpactChart data={d.byType} /></Card>
        <Card title="月度回收趨勢" subtitle="近 12 個月"><MonthlyTrendChart data={d.monthly} /></Card>
        <Card title="各向度淨社會價值" subtitle={`追蹤配對 ${d.sroi.pairs} 筆；${fmtNum(d.sroi.confirmedShare * 100)}% 來自 T2/T3 確認數據`}
          action={<Link href="/admin/parameters" className="btn-ghost btn-sm">調整參數</Link>}>
          <SroiDimChart data={d.sroi.dims} />
        </Card>
        <Card title="五大向度平均分數變化" className="xl:col-span-2"><DimensionTrendChart data={d.dimTrend} /><DimTrendTable rows={d.dimTrend} /></Card>
        <Card title="督導區參與概況" subtitle={`${d.org.activeRegions}／${d.org.regions} 個督導區已辦理活動`} className="xl:col-span-2"
          action={<Link href="/admin/organization" className="btn-ghost btn-sm">督導區帳號管理</Link>}>
          <RegionTable rows={d.byRegion} />
        </Card>
      </div>
      <section className="mt-6" aria-label="四階段問卷回收">
        <h2 className="mb-3 text-[19px]">四階段問卷回收</h2>
        <StageCards funnel={d.funnel} />
      </section>
      <Card title="活動影響力明細" className="mt-6" action={<a href={`/api/v1/admin/export?kind=events&format=xlsx${q}`} className="btn-ghost btn-sm"><FileSpreadsheet className="h-4 w-4" />匯出</a>}>
        <div className="rtable-wrap -mx-5 overflow-x-auto sm:-mx-6">
          <table className="table-base rtable min-w-[900px]">
            <thead><tr><th>活動</th><th>督導區／分會</th><th>日期</th><th>狀態</th><th className="text-right">T0</th><th className="text-right">T1</th><th className="text-right">T2</th><th className="text-right">T3</th><th className="text-right">社會價值</th><th className="text-right">SROI</th></tr></thead>
            <tbody>
              {d.events.map((e) => (
                <tr key={e.id}>
                  <td><Link href={`/admin/events#${e.id}`} className="font-bold text-forest hover:underline">{e.name}</Link><div className="text-[13px] text-ink-mute">{e.type}</div></td>
                  <td><div className="text-[13px] text-ink-mute">{e.region_name}</div>{e.branch_code} {e.branch_name}</td><td className="whitespace-nowrap">{fmtDate(e.event_date)}</td><td><PhaseBadge phase={e.phase} /></td>
                  {(['T0', 'T1', 'T2', 'T3'] as const).map((s) => <td key={s} className="text-right tabular-nums">{e.counts[s]}</td>)}
                  <td className="text-right tabular-nums">{fmtMoney(e.value)}</td>
                  <td className="text-right font-bold tabular-nums">{e.sroi ? e.sroi.toFixed(2) : '—'}{!e.confirmed && e.sroi > 0 && <span className="ml-1 text-[12px] font-normal text-gold-700">預估</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
