import Link from 'next/link';
import { ArrowRight, BarChart3, BellRing, ClipboardList, LayoutDashboard, QrCode, ShieldCheck, Sprout, Users } from 'lucide-react';
import { getDashboard } from '@/services/analytics';
import { STAGE_META, STAGES, stageCode } from '@/lib/types';
import { fmtMoney, fmtNum } from '@/lib/util';

export const dynamic = 'force-dynamic';

const STAGE_ICON = [ClipboardList, QrCode, BellRing, BellRing];
const STAGE_TONE = ['bg-gold', 'bg-sprout', 'bg-forest', 'bg-forest-900'];

export default async function HomePage() {
  const d = await getDashboard();
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-white">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full border-[28px] border-gold/10" />
        <div className="pointer-events-none absolute -right-20 -top-20 h-[360px] w-[360px] rounded-full border-[22px] border-sprout/10" />
        <div className="container-page relative grid items-center gap-10 py-14 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-sprout-50 px-4 py-1.5 text-[15px] font-bold text-sprout-700">
              <Sprout className="h-4 w-4" /> 綠色公益基金會 · 影響力指揮中心
            </div>
            <h1 className="text-[34px] leading-tight sm:text-[44px]">
              讓每一份善意<br /><span className="text-forest">都被看見、被衡量</span>
            </h1>
            <p className="mt-5 max-w-xl text-[18px] text-ink-soft">
              SIA 社會影響力評估平台以 <b className="text-ink">T-1 → T0 → T1 → T2</b> 四階段問卷，追蹤每一場活動與每一位參加者的改變歷程，
              並以 SROI（社會投資報酬率）呈現公益行動創造的社會價值。
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/branch" className="btn-primary"><ClipboardList className="h-5 w-5" />分會申請活動</Link>
              <Link href="/impact" className="btn-outline"><BarChart3 className="h-5 w-5" />查看影響力儀表板</Link>
              <Link href="/admin" className="btn-ghost"><LayoutDashboard className="h-5 w-5" />進入管理後台</Link>
            </div>
          </div>
          <div className="flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/sia-logo.png" alt="SIA 社會影響力評估 Logo" className="w-full max-w-[380px] mix-blend-multiply" />
          </div>
        </div>
      </section>

      {/* KPI */}
      <section className="border-y border-line bg-forest">
        <div className="container-page grid grid-cols-2 gap-px bg-forest md:grid-cols-4">
          {[
            ['累計場次', `${fmtNum(d.kpi.events)} 場`],
            ['有效參加人次', `${fmtNum(d.kpi.participants)} 人`],
            ['平均回收率', `${fmtNum(d.kpi.avgRate * 100)}%`],
            ['SROI 社會投資報酬', `1 : ${d.kpi.sroi.toFixed(2)}`],
          ].map(([k, v]) => (
            <div key={k} className="bg-forest px-4 py-7 text-center">
              <div className="text-[15px] font-bold text-white/70">{k}</div>
              <div className="mt-1 text-[28px] font-black text-white sm:text-[32px]">{v}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 流程 */}
      <section className="container-page py-16">
        <div className="mb-10 text-center">
          <div className="text-[14px] font-bold tracking-[0.25em] text-gold-700">FOUR-STAGE TRACKING</div>
          <h2 className="mt-2 text-[28px]">四階段影響力追蹤生命週期</h2>
          <p className="mx-auto mt-2 max-w-2xl text-ink-soft">分會建立活動時，系統一鍵產生 4 份綁定同一活動代碼與時間鎖的問卷連結，到期自動解鎖並推播提醒。</p>
        </div>
        <ol className="grid gap-4 md:grid-cols-4">
          {STAGES.map((s, i) => {
            const Icon = STAGE_ICON[i];
            const f = d.funnel[i];
            return (
              <li key={s} className="card relative p-6">
                <div className={`mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl text-white ${STAGE_TONE[i]}`}>
                  <Icon className="h-7 w-7" />
                </div>
                <div className="text-[15px] font-black tracking-widest text-gold-700">{stageCode(s)}</div>
                <h3 className="mt-1 text-[20px]">{STAGE_META[s].label.replace(`${stageCode(s)} `, '')}</h3>
                <p className="mt-2 text-[16px] text-ink-soft">{STAGE_META[s].desc}</p>
                <div className="mt-4 border-t border-line pt-3 text-[15px] text-ink-mute">累計回收 <b className="text-forest">{fmtNum(f.count)}</b> 份</div>
                {i < 3 && <ArrowRight className="absolute -right-5 top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 rounded-full bg-white p-1 text-sprout shadow md:block" />}
              </li>
            );
          })}
        </ol>
      </section>

      {/* 特色 */}
      <section className="bg-white py-16">
        <div className="container-page grid gap-6 md:grid-cols-3">
          {[
            { icon: ShieldCheck, title: '個資保護優先', desc: '手機號碼以伺服器端金鑰 HMAC 雜湊作為唯一識別，串聯 T-1～T2；所有畫面與報表一律遮罩為 0912-***-678。' },
            { icon: Users, title: '一般／幹部雙題組', desc: '依填答者身分自動切換差異題組，後續階段沿用基線身分，確保追蹤比較一致。' },
            { icon: BarChart3, title: 'SROI 即時計算', desc: `可調整權重、財務代理、無謂損失與替代效果；目前預估社會價值 ${fmtMoney(d.kpi.totalValue)}。` },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl bg-canvas p-6">
              <Icon className="h-9 w-9 text-sprout" />
              <h3 className="mt-3 text-[20px]">{title}</h3>
              <p className="mt-2 text-ink-soft">{desc}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
