/** SROI 驗收案例（05_驗收案例）：npx tsx tests/sroi-acceptance.ts */
import { computeEventSroi, webThreshold, reportThreshold, type EngineEvent, type EngineQuestion, type EngineResponse } from '../src/lib/sroi-engine';
import { DEFAULT_GLOBAL, DEFAULT_INDICATORS, DEFAULT_TYPE_SETTINGS, type SroiConfig } from '../src/lib/sroi-config';
import { DEFAULT_QUESTION_MAPPING } from '../src/lib/sroi-default-mapping';
import type { Role, Stage } from '../src/lib/types';

const cfg = (patch: (c: SroiConfig) => void = () => {}): SroiConfig => {
  const c: SroiConfig = JSON.parse(JSON.stringify({ global: DEFAULT_GLOBAL, indicators: DEFAULT_INDICATORS, types: DEFAULT_TYPE_SETTINGS, mappings: DEFAULT_QUESTION_MAPPING }));
  patch(c); return c;
};
const scale = (id: string): EngineQuestion => ({ id, type: 'scale' });
const num = (id: string, max = 300): EngineQuestion => ({ id, type: 'number', min: 0, max });
const dur: EngineQuestion = { id: 't3_duration', type: 'single', options: ['已經沒有或沒有改變', '1 年', '2 年', '3 年', '4 年', '5 年以上'] };
const dw: EngineQuestion = { id: 't3_deadweight', type: 'single', options: ['不會發生（0%）', '不太可能（25%）', '一半一半（50%）', '很可能（75%）', '一定會發生（100%）', '我沒有明顯改變'] };
const at: EngineQuestion = { id: 't3_attribution', type: 'single', options: ['完全不是（0%）', '少部分（25%）', '一半（50%）', '大部分（75%）', '完全是（100%）', '我沒有明顯改變'] };
const run = (s: string): EngineQuestion => ({ id: `${s}_run_freq`, type: 'single', options: ['幾乎不運動', '每月 1–3 次', '每週 1–2 次', '每週 3 次以上'] });
const keys = ['health', 'social', 'environment', 'wellbeing', 'civic'];
function qs(stage: Stage, role: Role, type: string): EngineQuestion[] {
  const s = stage.toLowerCase();
  if (stage === 'T1') return role === 'cadre' ? [num('t1_service_hours', 24)] : [];
  const out = keys.map((k) => scale(`${s}_${k}`));
  out.push(num(`${s}_vol_month`));
  if (type === 'vegrun') { out.push(num(`${s}_veg_days`, 7)); out.push(run(s)); }
  if (type === 'greenfood') out.push(num(`${s}_veg_meals`, 21));
  if (stage === 'T3') out.push(dur, dw, at);
  return out;
}
let seq = 0;
const P = (stages: Partial<Record<Stage, Record<string, unknown>>>, role: Role = 'general'): EngineResponse[] => {
  const pid = `p${++seq}`;
  return Object.entries(stages).map(([st, a]) => ({ pid, stage: st as Stage, role, answers: a as EngineResponse['answers'] }));
};
const ev = (type: string, responses: EngineResponse[], extra: Partial<EngineEvent> = {}): EngineEvent => ({
  id: 'TEST', typeKey: type, budget: 0, actualCount: null, extraCadreHours: 0, manual: {},
  questions: (st, r) => qs(st, r, type), setId: () => 'NO-SET', responses, ...extra,
});
let pass = 0, fail = 0;
const check = (name: string, got: unknown, want: unknown) => {
  const ok = typeof want === 'number' ? Math.abs(Number(got) - want) < 1 : JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else fail++;
  console.log(`${ok ? '✔' : '✘'} ${name}：${JSON.stringify(got)}${ok ? '' : `（預期 ${JSON.stringify(want)}）`}`);
};
const ind = (r: ReturnType<typeof computeEventSroi>, id: string) => r.indicators.find((x) => x.id === id)!;
const full = (h: number, so: number, en: number, v: number, extra: Record<string, unknown> = {}) => ({ t0_health: h, t0_social: so, t0_environment: en, t0_wellbeing: 3, t0_civic: 3, t0_vol_month: v, ...extra });
const end = (h: number, so: number, en: number, v: number, extra: Record<string, unknown> = {}) => ({ t2_health: h, t2_social: so, t2_environment: en, t2_wellbeing: 3, t2_civic: 3, t2_vol_month: v, ...extra });

// §5 兩人案例：A1 進退各 1、A2 淨增 2、A3 淨增 1、A4 月時數 4 → 10；支出 10,000＋幹部 8 小時
{
  const rs = [
    ...P({ T0: full(2, 2, 2, 1), T2: end(4, 4, 4, 4) }),
    ...P({ T0: full(4, 2, 3, 3), T2: end(2, 4, 3, 6) }),
    ...P({ T1: { t1_service_hours: 8 } }, 'cadre'),
  ];
  const r = computeEventSroi(ev('vegrun', rs, { budget: 10000 }), cfg());
  check('§5 A1 0 元', ind(r, 'A1').v1, 0);
  check('§5 A2 686 元', ind(r, 'A2').v1, 686);
  check('§5 A3 50 元', ind(r, 'A3').v1, 50);
  check('§5 A4 72 小時', ind(r, 'A4').netQty, 72);
  check('§5 A4 3,690 元', ind(r, 'A4').v1, 3690);
  check('§5 第 1 年價值 4,426 元', r.v1, 4426);
  check('§5 投入 11,640 元', r.investment.total, 11640);
  check('§5 SROI 0.38', Number(r.sroi1!.toFixed(2)), 0.38);
  check('R21 淨社會價值 −7,214 元', r.net1, -7214);
}
// T01 期末優先 T3
{
  const r = computeEventSroi(ev('vegrun', P({ T0: { t0_health: 3 }, T2: { t2_health: 5 }, T3: { t3_health: 1, t3_duration: '1 年' } })), cfg());
  check('T01 只用 T3，A1 記 −1 人', ind(r, 'A1').netQty, -1);
}
// T02 同題缺答不回補
{
  const r = computeEventSroi(ev('vegrun', P({ T0: { t0_health: 2, t0_social: 2 }, T2: { t2_health: 4, t2_social: 5 }, T3: { t3_health: 4, t3_duration: '1 年' } })), cfg());
  check('T02 A2 排除該人（n=0）', ind(r, 'A2').n, 0);
  check('T02 A1 照算 +1', ind(r, 'A1').netQty, 1);
}
// T03 無追蹤
{
  const r = computeEventSroi(ev('vegrun', P({ T0: { t0_health: 2 }, T1: {} })), cfg());
  check('T03 不形成配對', r.M, 0);
}
// T04 僅 T2，森林
{
  const r = computeEventSroi(ev('earthday', P({ T0: { t0_health: 1 }, T2: { t2_health: 5 } })), cfg());
  check('T04 第 1 年 +1、第 2 年 0', ind(r, 'A1').years!.map((y) => y.q).slice(0, 2), [1, 0]);
}
// T05 年限上限
{
  const a = computeEventSroi(ev('earthday', P({ T0: { t0_health: 1 }, T3: { t3_health: 5, t3_duration: '5 年以上' } })), cfg());
  const b = computeEventSroi(ev('vegrun', P({ T0: { t0_health: 1 }, T3: { t3_health: 5, t3_duration: '5 年以上' } })), cfg());
  check('T05 森林 5 年', a.persons[0].years, 5);
  check('T05 路跑 1 年', b.persons[0].years, 1);
}
// T06 零年退步（D01）
{
  const r0 = computeEventSroi(ev('vegrun', P({ T0: { t0_health: 4 }, T3: { t3_health: 2, t3_duration: '已經沒有或沒有改變' } })), cfg((c) => { c.global.negativeMinYears = 0; }));
  check('T06（現行規則）各年不扣', ind(r0, 'A1').netQty, 0);
  const r1 = computeEventSroi(ev('vegrun', P({ T0: { t0_health: 4 }, T3: { t3_health: 2, t3_duration: '已經沒有或沒有改變' } })), cfg());
  check('T06（D01 建議，預設）退步至少扣 1 年', ind(r1, 'A1').netQty, -1);
}
// T07 同題雙用途
{
  const r = computeEventSroi(ev('greenfood', P({ T0: { t0_environment: 2 }, T2: { t2_environment: 4 } })), cfg());
  check('T07 A3 +1', ind(r, 'A3').netQty, 1);
  check('T07 G1 +1', ind(r, 'G1').gained, 1);
  check('T07 只計 A3 金額（50 元）', r.v1, 50);
}
// T08 V1 兩種來源
{
  const a = computeEventSroi(ev('vegrun', P({ T0: { t0_veg_days: 1 }, T2: { t2_veg_days: 2 } })), cfg());
  const b = computeEventSroi(ev('greenfood', P({ T0: { t0_veg_meals: 3 }, T2: { t2_veg_meals: 6 } })), cfg());
  check('T08 路跑 52 天', ind(a, 'V1').env!.days, 52);
  check('T08 路跑 149.76 kg', ind(a, 'V1').env!.kg, 149.76);
  check('T08 評鑑 52 天', ind(b, 'V1').env!.days, 52);
}
// T09 V2 達標
{
  const rs = [
    ...P({ T0: { t0_run_freq: '每週 1–2 次' }, T2: { t2_run_freq: '每週 3 次以上' } }),
    ...P({ T0: { t0_run_freq: '每週 3 次以上' }, T2: { t2_run_freq: '每週 3 次以上' } }),
    ...P({ T0: { t0_run_freq: '每週 3 次以上' }, T2: { t2_run_freq: '幾乎不運動' } }),
    ...P({ T0: { t0_run_freq: '幾乎不運動' }, T2: { t2_run_freq: '每月 1–3 次' } }),
  ];
  const r = computeEventSroi(ev('vegrun', rs), cfg());
  check('T09 新增 1 人', ind(r, 'V2').gained, 1);
  check('T09 另列轉為未達標 1 人', ind(r, 'V2').lost, 1);
}
// T10 兩種比例
{
  const r = computeEventSroi(ev('vegrun', P({ T0: { t0_health: 3 }, T3: { t3_health: 3, t3_duration: '1 年', t3_deadweight: '很可能（75%）', t3_attribution: '大部分（75%）' } })), cfg());
  check('T10 無謂損失參考 75%', ind(r, 'DW').ref!.avg, 0.75);
  check('T10 歸因於他人參考 25%', ind(r, 'AT').ref!.avg, 0.25);
}
// T11 折減率空白
{
  const r = computeEventSroi(ev('vegrun', P({ T0: { t0_health: 1, t0_vol_month: 0 }, T2: { t2_health: 3, t2_vol_month: 2 } })), cfg((c) => { c.indicators.find((i) => i.id === 'A4')!.dropoff = null; }));
  check('T11 A4 待補', ind(r, 'A4').status, 'pending');
  check('T11 A1 照算 4,800 × 0.25', ind(r, 'A1').v1, 1200);
}
// T12 衰減與折現
{
  const c = cfg((c) => {
    const a = c.indicators.find((i) => i.id === 'A1')!; a.price = 100; a.deadweight = 0; a.attribution = 0; a.displacement = 0; a.dropoff = 10;
    c.global.discountRate = 10;
  });
  const r = computeEventSroi(ev('earthday', P({ T0: { t0_health: 1 }, T3: { t3_health: 5, t3_duration: '2 年' } }), { budget: 100 }), c);
  check('T12 首年 SROI 1.00', Number(r.sroi1!.toFixed(2)), 1);
  check('T12 預測 SROI 1.65', Number(r.sroiForecast!.toFixed(2)), 1.65);
}
// T13 有效零值
{
  const r = computeEventSroi(ev('vegrun', P({ T0: { t0_vol_month: 2 }, T2: { t2_vol_month: 0 } })), cfg());
  check('T13 A4 −24 小時', ind(r, 'A4').netQty, -24);
}
// T14 生活滿意度
{
  const rs = [...P({ T0: { t0_wellbeing: 2 }, T2: { t2_wellbeing: 4 } }), ...P({ T0: { t0_wellbeing: 4 }, T2: { t2_wellbeing: 4 } }), ...P({ T0: { t0_wellbeing: 5 }, T2: {} })];
  const r = computeEventSroi(ev('vegrun', rs), cfg());
  check('T14 A5 平均 3 → 4 分', ind(r, 'A5').mean, { b: 3, e: 4 });
}
// R01～R04：以淨量直接驗證年度價值公式
{
  const K = 0.25, d = 0.3, r = 0.02125;
  const v1 = 98 * 4800 * K + 80 * 1372 * K + 122 * 200 * K + 70 * 205 * K;
  check('R01 首年 154,728 元', v1, 154728);
  check('R01 SROI 0.52', Number((v1 / 300000).toFixed(2)), 0.52);
  let pv = 0; for (let t = 1; t <= 3; t++) pv += (v1 * Math.pow(1 - d, t - 1)) / Math.pow(1 + r, t);
  check('R02 三年現值 326,538 元', pv, 326538);
  check('R02 SROI 1.09', Number((pv / 300000).toFixed(2)), 1.09);
  // R03、R04 以引擎驗算：森林，A1 單獨
  const mk = (n: number, y: string) => Array.from({ length: n }, () => P({ T0: { t0_health: 1 }, T3: { t3_health: 5, t3_duration: y } })).flat();
  const r3 = computeEventSroi(ev('earthday', mk(98, '5 年以上')), cfg());
  check('R03 A1 五年現值 310,685 元', ind(r3, 'A1').pv, 310685);
  const r4 = computeEventSroi(ev('earthday', [...mk(40, '1 年'), ...mk(30, '3 年'), ...mk(28, '5 年以上')]), cfg());
  check('R04 各年淨人數', ind(r4, 'A1').years!.map((y) => y.q), [98, 58, 58, 28, 28]);
  check('R04 現值 211,743 元', ind(r4, 'A1').pv, 211743);
}
// R15、R22 門檻
check('R15 網站門檻 20/40/200 人', [20, 40, 200].map((n) => webThreshold(n, DEFAULT_GLOBAL)), [10, 20, 30]);
check('R22 正式報告門檻 12/41/200 人', [12, 41, 200].map((n) => reportThreshold(n, DEFAULT_GLOBAL)), [10, 29, 100]);
// R20 路跑環境帳：每週增加 3 天
{
  const r = computeEventSroi(ev('vegrun', P({ T0: { t0_veg_days: 1 }, T2: { t2_veg_days: 4 } })), cfg());
  check('R20 449.28 公斤', ind(r, 'V1').env!.kg, 449.28);
}
// R23 參考平均
{
  const rs = [
    ...P({ T0: { t0_health: 3 }, T3: { t3_health: 3, t3_duration: '1 年', t3_attribution: '少部分（25%）' } }),
    ...P({ T0: { t0_health: 3 }, T3: { t3_health: 3, t3_duration: '1 年', t3_attribution: '大部分（75%）' } }),
    ...P({ T0: { t0_health: 3 }, T3: { t3_health: 3, t3_duration: '1 年', t3_attribution: '我沒有明顯改變' } }),
  ];
  const r = computeEventSroi(ev('vegrun', rs), cfg());
  check('R23 3 人填答、2 筆有效、平均 50%', ind(r, 'AT').ref, { answered: 3, valid: 2, avg: 0.5 });
}
// 預設題目對應：以正式模板編號讀取（A3＋G1）
{
  const r = computeEventSroi({ ...ev('greenfood', P({ T0: { t0_environment: 2 }, T2: { t2_environment: 4 } })), setId: (s, role) => `QS-GREENFOOD-${s}-${role === 'cadre' ? 'C' : 'G'}` }, cfg());
  check('預設對應 A3＋G1', [ind(r, 'A3').netQty, ind(r, 'G1').gained], [1, 1]);
}
console.log(`\n通過 ${pass}／${pass + fail}`);
if (fail) process.exit(1);
