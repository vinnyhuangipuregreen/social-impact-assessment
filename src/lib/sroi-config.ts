/**
 * 問卷參數設定（SROI 運算設定）
 *
 * 一份設定＝成果指標（03_參數對照）＋活動類型設定（04 §19～21）＋題目對應（02_選項邏輯）＋全域係數。
 * 每次儲存都成為一個新版本（sia_sroi_versions），報表一律以最新版本即時重算，並保留歷程可追溯。
 */

/** 運算方式 */
export type SroiMethod =
  | 'score'      // 量表 E−B ≥ 門檻記 +1、≤ −門檻記 −1（計價：淨人數）
  | 'hours'      // 數值 (E−B) × 月數（計價：年淨時數）
  | 'mean'       // 只看 B、E 平均分數
  | 'days'       // 蔬食天數 (E−B) × 週數，換算減碳（環境帳）
  | 'threshold'  // 選項標準值 0／1：B=0 且 E=1 記新增 1 人
  | 'rise'       // E−B ≥ 門檻記 1 人（只計數量，與其他指標共用答案）
  | 'manual'     // 分會／總部人工填報
  | 'duration'   // 效益年限（控制分子）
  | 'reference'  // 比例參考平均（無謂損失、歸因）
  | 'cost'       // 投入成本（幹部服務時數 × 時薪）
  | 'store';     // 只保存原答

/** 處理方式 */
export type SroiTreatment = 'value' | 'score' | 'count' | 'env' | 'cost' | 'control' | 'reference' | 'none';

export const METHOD_LABEL: Record<SroiMethod, string> = {
  score: '量表進退步人數', hours: '義工時數差 × 月數', mean: '平均分數', days: '蔬食天數與減碳', threshold: '達標人數',
  rise: '上升人數', manual: '人工填報', duration: '效益年限', reference: '比例參考平均', cost: '投入成本', store: '只保存原答',
};
export const TREATMENT_LABEL: Record<SroiTreatment, string> = {
  value: '計價', score: '只看分數', count: '只計數量', env: '環境帳', cost: '投入成本', control: '控制分子', reference: '參考', none: '不計價',
};

export interface SroiIndicator {
  id: string;
  name: string;
  method: SroiMethod;
  treatment: SroiTreatment;
  unit: string;
  /** 每人處理與彙總方式（說明文字） */
  description: string;
  /** 計價用：單價（元），非計價為 null */
  price: number | null;
  /** 代理變數／憑據 */
  proxy: string;
  /** 單價出處（機構） */
  sourceOrg: string;
  /** 單價原始出處網址 */
  sourceUrl: string;
  /** 折減率出處或假設說明 */
  rateSource: string;
  /** 四項折減率（%，0～100；null＝待補，不可當成 0%） */
  deadweight: number | null;
  attribution: number | null;
  displacement: number | null;
  dropoff: number | null;
  rateStatus: 'provisional' | 'final';
  /** 系統指標（效益年限、參考比例、投入、未連結）不可停用 */
  system?: boolean;
  active: boolean;
}

export interface SroiTypeSetting {
  /** 效益年限上限（年） */
  capYears: number;
  /** 預設勾選的成果指標 */
  indicators: string[];
}

export interface SroiGlobal {
  /** 折現率（%） */
  discountRate: number;
  /** 量表進步門檻（分） */
  improveThreshold: number;
  /** 義工時數年化月數 */
  volMonths: number;
  /** 蔬食天數年化週數 */
  vegWeeks: number;
  /** 蔬食評鑑：每天餐數（餐數換算天數） */
  mealsPerDay: number;
  /** 每一蔬食日減碳（公斤 CO₂e）＝7.04−4.16 */
  co2KgPerVegDay: number;
  /** 幹部服務時薪（元） */
  cadreWage: number;
  /** 負改變（退步）最低計算年限：0＝年限 0 時不扣減；1＝退步至少扣 1 年（D01） */
  negativeMinYears: number;
  /** 有 T3 但效益年限缺答：pending＝暫緩該人逐年計價（D07）；one＝視為 1 年 */
  missingDuration: 'pending' | 'one';
  /** 網站公開門檻：M ≥ max(最低人數, min(上限人數, 比例 × N)) */
  webMin: number; webMax: number; webRatio: number;
  /** 正式報告門檻 */
  reportMin: number; reportMax: number; reportRatio: number;
}

export interface QuestionMapping {
  /** 對應的成果指標（可多個，例如 A3＋G1 共用答案）；NONE＝只保存原答 */
  rules: string[];
  /** 單選題各選項的標準值；null＝排除於計算（例如「我沒有明顯改變」） */
  values?: Record<string, number | null>;
}

export interface SroiConfig {
  global: SroiGlobal;
  indicators: SroiIndicator[];
  types: Record<string, SroiTypeSetting>;
  /** 題目對應：問卷模板編號 → 題目代碼 → 對應 */
  mappings: Record<string, Record<string, QuestionMapping>>;
}

const RATES = { deadweight: 50, attribution: 50, displacement: 0, dropoff: 30, rateStatus: 'provisional' as const, rateSource: '需求書 §2 暫定折減率（待總部定案）' };
const NOV = { price: null, proxy: '', sourceOrg: '', sourceUrl: '', rateSource: '', deadweight: null, attribution: null, displacement: null, dropoff: null, rateStatus: 'provisional' as const };

/** 03_參數對照：成果指標初始設定 */
export const DEFAULT_INDICATORS: SroiIndicator[] = [
  { id: 'A1', name: '身心健康', method: 'score', treatment: 'value', unit: '淨人數／年', active: true,
    description: 'E−B ≥ 1 記 +1，≤ −1 記 −1，其餘 0。按有效年限逐年加總，同一人每項最多增減 1 人。',
    price: 4800, proxy: '3 次心理諮商，每次 1,600 元', sourceOrg: '衛生福利部', sourceUrl: '', ...RATES },
  { id: 'A2', name: '社會連結', method: 'score', treatment: 'value', unit: '淨人數／年', active: true,
    description: 'E−B ≥ 1 記 +1，≤ −1 記 −1，其餘 0。按有效年限逐年加總，同一人每項最多增減 1 人。',
    price: 1372, proxy: '與親友一日出遊 1 次', sourceOrg: '交通部觀光署', sourceUrl: '', ...RATES },
  { id: 'A3', name: '環境意識與行動', method: 'score', treatment: 'value', unit: '淨人數／年', active: true,
    description: 'E−B ≥ 1 記 +1，≤ −1 記 −1，其餘 0。按有效年限逐年加總，同一人每項最多增減 1 人。',
    price: 200, proxy: '自然教育中心單日課程 1 堂', sourceOrg: '八仙山自然教育中心', sourceUrl: '', ...RATES },
  { id: 'A4', name: '公民參與（義工時數）', method: 'hours', treatment: 'value', unit: '小時／年', active: true,
    description: '每人 (E−B) × 12 個月（保留負值）。按年限加總後乘義工時數單價與折減係數。',
    price: 205, proxy: '比參加前增加的義工時數 × 最低時薪', sourceOrg: '勞動部', sourceUrl: '', ...RATES },
  { id: 'A5', name: '生活滿意', method: 'mean', treatment: 'score', unit: '分', active: true, ...NOV,
    description: '同一批有效配對者的 B、E 各自平均，並列兩個平均分數。不計價。' },
  { id: 'CIVIC', name: '公益參與意願', method: 'mean', treatment: 'score', unit: '分', active: true, ...NOV,
    description: '只呈現有效配對的 B、E 平均分數，不可替代 A4。' },
  { id: 'V1', name: '新增蔬食天數', method: 'days', treatment: 'env', unit: '天、公噸 CO₂e', active: true, ...NOV,
    description: 'Σ(E−B) × 52 週（蔬食評鑑先將餐數 ÷ 3）得淨天數；× 2.88 公斤 CO₂e 換算減碳，標示情境推估。不貨幣化。' },
  { id: 'V2', name: '新增規律運動', method: 'threshold', treatment: 'count', unit: '人', active: true, ...NOV,
    description: 'B 未達每週 3 次、E 達每週 3 次以上記新增 1 人；由達標轉為未達標另列人數，不抵銷。' },
  { id: 'G1', name: '外食改選蔬食', method: 'rise', treatment: 'count', unit: '人', active: true, ...NOV,
    description: 'E−B ≥ 1 記 1 人。與 A3 共用環境題答案，只由 A3 計價。' },
  { id: 'V3', name: '糧食捐助', method: 'manual', treatment: 'count', unit: '公斤', active: true, ...NOV,
    description: '直接呈現分會填報量（依捐贈收據），不從問卷推估。' },
  { id: 'F1', name: '樹苗存活株數', method: 'manual', treatment: 'env', unit: '株', active: true, ...NOV,
    description: '按每年林地紀錄填報，直接列示，不換算金額。' },
  { id: 'F2', name: '復育面積', method: 'manual', treatment: 'env', unit: '公頃', active: true, ...NOV,
    description: '按林地紀錄填報，直接列示，不換算金額。' },
  { id: 'F3', name: '森林碳吸存', method: 'manual', treatment: 'env', unit: '公噸 CO₂e', active: true, ...NOV,
    description: '按專業單位估算填報，直接列示，不換算金額，與蔬食減碳分開。' },
  { id: 'F4', name: '在地就業與山茶生計', method: 'manual', treatment: 'count', unit: '小時', active: true, ...NOV,
    description: '按工時與薪資紀錄填報，直接列示，不換算金額。' },
  { id: 'F5', name: '生態觀察紀錄', method: 'manual', treatment: 'count', unit: '筆', active: true, ...NOV,
    description: '按有定位的生態照片填報，直接列示，不換算金額。' },
  { id: 'G2', name: '完成低碳改善餐廳', method: 'manual', treatment: 'count', unit: '家', active: true, ...NOV,
    description: '直接顯示已完成改善的家數，不加總受訪者造訪或推薦的店家數。' },
  { id: 'YEAR', name: '效益年限', method: 'duration', treatment: 'control', unit: '年', active: true, system: true, ...NOV,
    description: '逐人取 T3 答案與活動類型上限的較小值；僅有 T2 時取 1 年。' },
  { id: 'DW', name: '無謂損失參考', method: 'reference', treatment: 'reference', unit: '比例', active: true, system: true, ...NOV,
    description: 'T3 填答的比例取平均，排除「我沒有明顯改變」，並列填答人數。僅供總部參考，不自動改寫折減率。' },
  { id: 'AT', name: '歸因於他人參考', method: 'reference', treatment: 'reference', unit: '比例', active: true, system: true, ...NOV,
    description: '排除「我沒有明顯改變」，逐筆取 1 − 活動貢獻比例後平均，並列填答人數。僅供總部參考。' },
  { id: 'INPUT', name: '幹部服務時數', method: 'cost', treatment: 'cost', unit: '小時 → 元', active: true, system: true, ...NOV,
    description: '投入＝活動支出＋Σ 幹部當天服務時數 × 205 元；未填 T1 由分會補登，與 A4 分開。' },
  { id: 'NONE', name: '其他題目（只保存原答）', method: 'store', treatment: 'none', unit: '原單位', active: true, system: true, ...NOV,
    description: '依模板保存原答，不計價、不替代已連結題目。' },
];

const BASE = ['A1', 'A2', 'A3', 'A4', 'A5', 'CIVIC'];
/** 04 §19～21：活動類型預設勾選與年限上限 */
export const DEFAULT_TYPE_SETTINGS: Record<string, SroiTypeSetting> = {
  vegrun: { capYears: 1, indicators: [...BASE, 'V1', 'V2', 'V3'] },
  earthday: { capYears: 5, indicators: [...BASE, 'F1', 'F2', 'F3', 'F4', 'F5'] },
  greenfood: { capYears: 1, indicators: [...BASE, 'V1', 'G1', 'G2'] },
};

export const DEFAULT_GLOBAL: SroiGlobal = {
  discountRate: 2.125, improveThreshold: 1, volMonths: 12, vegWeeks: 52, mealsPerDay: 3, co2KgPerVegDay: 2.88, cadreWage: 205,
  negativeMinYears: 1, missingDuration: 'pending',
  webMin: 10, webMax: 30, webRatio: 50, reportMin: 10, reportMax: 100, reportRatio: 70,
};

/** 系統一律計算的指標（不受活動類型勾選影響） */
export const SYSTEM_INDICATORS = ['YEAR', 'DW', 'AT', 'INPUT'];

export const RATE_FIELDS = [
  { key: 'deadweight', label: '無謂損失' }, { key: 'attribution', label: '歸因於他人' },
  { key: 'displacement', label: '替代效果' }, { key: 'dropoff', label: '年衰減' },
] as const;
export type RateField = (typeof RATE_FIELDS)[number]['key'];

export const GLOBAL_FIELDS: { key: keyof SroiGlobal; label: string; unit: string; min: number; max: number; step: number; help: string }[] = [
  { key: 'discountRate', label: '折現率', unit: '%', min: 0, max: 20, step: 0.001, help: '預測型 SROI 逐年折現（首年也折現）。需求書 §2 初始值 2.125%。' },
  { key: 'improveThreshold', label: '量表進步門檻', unit: '分', min: 0.5, max: 4, step: 0.5, help: '期末比 T0 增加（減少）至少此分數才記進步（退步）1 人（D11）。' },
  { key: 'volMonths', label: '義工時數年化月數', unit: '個月', min: 1, max: 12, step: 1, help: 'A4：每月時數差 × 月數換算全年（D03）。' },
  { key: 'vegWeeks', label: '蔬食天數年化週數', unit: '週', min: 1, max: 52, step: 1, help: 'V1：每週天數差 × 週數（D04）。' },
  { key: 'mealsPerDay', label: '每天餐數', unit: '餐', min: 1, max: 6, step: 1, help: 'V1：蔬食評鑑以餐數填答，先除以每天餐數換算天數。' },
  { key: 'co2KgPerVegDay', label: '每一蔬食日減碳', unit: '公斤 CO₂e', min: 0, max: 20, step: 0.01, help: '7.04−4.16＝2.88（Scarborough 等人，2023）。' },
  { key: 'cadreWage', label: '幹部服務時薪', unit: '元', min: 1, max: 10000, step: 1, help: '投入＝活動支出＋幹部當天服務總時數 × 時薪（2027 年最低工資 205 元）。' },
  { key: 'negativeMinYears', label: '退步最低計算年限', unit: '年', min: 0, max: 5, step: 1, help: '效益年限為 0 但有退步者，至少以此年數扣減（D01）。0＝不扣減；建議 1，避免高估。' },
];

/** 依答案題目代碼推斷預設對應（新增的活動類型或新題目沒有明確對應時使用） */
export function inferRules(key: string, enabled: string[]): string[] {
  const has = (id: string) => enabled.includes(id);
  switch (key) {
    case 'health': return ['A1'];
    case 'social': return ['A2'];
    case 'environment': return has('G1') ? ['A3', 'G1'] : ['A3'];
    case 'vol_month': return ['A4'];
    case 'wellbeing': return ['A5'];
    case 'civic': return ['CIVIC'];
    case 'veg_days': case 'veg_meals': return ['V1'];
    case 'run_freq': return ['V2'];
    case 'duration': return ['YEAR'];
    case 'deadweight': return ['DW'];
    case 'attribution': return ['AT'];
    case 'service_hours': return ['INPUT'];
    default: return ['NONE'];
  }
}

/** 依選項文字推斷標準值 */
export function inferOptionValue(rule: string, option: string): number | null | undefined {
  if (/沒有明顯改變/.test(option)) return null;
  if (rule === 'YEAR') {
    if (/已經沒有|沒有改變|不到|未持續/.test(option)) return 0;
    const m = option.match(/(\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) : undefined;
  }
  if (rule === 'DW' || rule === 'AT') {
    const m = option.match(/(\d+(?:\.\d+)?)\s*%/);
    return m ? Number(m[1]) / 100 : undefined;
  }
  if (rule === 'V2') return /每週\s*3\s*次以上|3\s*次以上/.test(option) ? 1 : 0;
  return undefined;
}

/** 題目代碼去掉階段前綴：t0_health → health */
export const keyOf = (qid: string) => qid.replace(/^t[0-3]_/i, '');
