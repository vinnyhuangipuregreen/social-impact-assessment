import { BarChart3, BellRing, ClipboardList, QrCode, ShieldCheck, Sprout, Users } from 'lucide-react';
import { STAGE_META, STAGES } from '@/lib/types';

export const dynamic = 'force-dynamic';

const STAGE_ICON = [ClipboardList, QrCode, BellRing, BellRing];
const STAGE_TONE = ['bg-gold', 'bg-sprout', 'bg-forest', 'bg-forest-900'];
const FEATURES = [
  { icon: ShieldCheck, title: '個資保護優先', desc: '手機號碼以伺服器端金鑰 HMAC 雜湊串聯 T0～T3，畫面與報表一律遮罩。' },
  { icon: Users, title: '一般／幹部雙題組', desc: '依身分自動切換題組，後續階段沿用基線身分，追蹤比較一致。' },
  { icon: BarChart3, title: 'SROI 即時計算', desc: '可調整權重、財務代理、無謂損失與替代效果。' },
];

/** 首頁：桌機版一個畫面呈現全部資訊（主視覺＋三大特色＋四階段追蹤），平板與手機依序堆疊 */
export default function HomePage() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-white via-white to-canvas">
      <div className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full border-[28px] border-gold/10" aria-hidden />
      <div className="pointer-events-none absolute -right-16 -top-16 h-[340px] w-[340px] rounded-full border-[20px] border-sprout/10" aria-hidden />
      <div className="pointer-events-none absolute -bottom-40 -left-40 h-[420px] w-[420px] rounded-full bg-sprout/5 blur-3xl" aria-hidden />

      <div className="container-page relative flex flex-col gap-8 py-10 sm:py-12 lg:min-h-[calc(100svh-72px)] lg:justify-center lg:gap-8 lg:py-6 2xl:gap-10">
        {/* 主視覺 */}
        <div className="grid items-center gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:gap-12">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-sprout-50 px-4 py-1.5 text-[15px] font-bold text-sprout-700">
              <Sprout className="h-4 w-4" aria-hidden /> 綠色公益基金會 · 影響力指揮中心
            </div>
            <h1 className="text-[32px] leading-[1.2] sm:text-[40px] xl:text-[46px]">
              讓每一份善意<br /><span className="text-forest">都被看見、被衡量</span>
            </h1>
            <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-ink-soft sm:text-[18px]">
              永續影響力評估平台以 <b className="text-ink">T0 → T1 → T2 → T3</b> 四階段問卷，追蹤每一場活動與每一位參加者的改變歷程，
              並以 SROI（社會投資報酬率）呈現公益行動創造的社會價值。
            </p>
            <ul className="mt-5 grid gap-3 sm:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, desc }) => (
                <li key={title} className="rounded-2xl border border-line bg-white/80 p-4 shadow-sm backdrop-blur">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sprout-50 text-sprout-700"><Icon className="h-5 w-5" aria-hidden /></span>
                    <h2 className="text-[16px] leading-snug">{title}</h2>
                  </div>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">{desc}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="order-first flex justify-center lg:order-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/sia-logo-square.webp" alt="綠色公益基金會 永續影響力評估 Logo" width={760} height={745}
              className="h-auto w-full max-w-[220px] sm:max-w-[280px] lg:max-w-[300px] 2xl:max-w-[340px]" />
          </div>
        </div>

        {/* 四階段追蹤 */}
        <div className="rounded-3xl border border-line bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[20px] sm:text-[22px]">四階段影響力追蹤生命週期</h2>
            <span className="text-[13px] font-bold tracking-[0.25em] text-gold-700">FOUR-STAGE TRACKING</span>
          </div>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
            {STAGES.map((s, i) => {
              const Icon = STAGE_ICON[i];
              return (
                <li key={s} className={`relative flex gap-3 rounded-2xl bg-canvas p-4 lg:rounded-none lg:bg-transparent lg:px-5 lg:py-1 ${i > 0 ? 'lg:border-l lg:border-line' : ''}`}>
                  <span className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white ${STAGE_TONE[i]}`}><Icon className="h-6 w-6" aria-hidden /></span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-black tracking-widest text-gold-700">{s}</div>
                    <h3 className="text-[17px] leading-snug">{STAGE_META[s].label.replace(`${s} `, '')}</h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-ink-soft">{STAGE_META[s].desc}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
