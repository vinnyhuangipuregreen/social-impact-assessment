import { z } from 'zod';

/** 問卷參數設定：只檢查形狀，欄位規則由 validateConfig 檢核（回傳逐欄錯誤） */
export const sroiConfigZ = z.object({
  global: z.record(z.any()),
  indicators: z.array(z.record(z.any())).max(200),
  types: z.record(z.object({ capYears: z.coerce.number(), indicators: z.array(z.string()).max(200) })),
  mappings: z.record(z.record(z.object({ rules: z.array(z.string()).max(10), values: z.record(z.number().nullable()).optional() }))),
});

const num = z.union([z.number(), z.string()]).transform((v) => (v === '' ? null : Number(v))).nullable()
  .refine((v) => v === null || (Number.isFinite(v) && v >= 0), '請輸入 0 以上的數字');

/** 活動 SROI 填報：實際參加人數、補登幹部時數、人工成果、取消不適用成果 */
export const eventSroiInputZ = z.object({
  actual_count: num.refine((v) => v === null || Number.isInteger(v), '實際參加人數須為整數').refine((v) => v === null || v <= 100000, '人數過大'),
  extra_cadre_hours: num.transform((v) => v ?? 0).refine((v) => v <= 100000, '時數過大'),
  manual: z.record(num).default({}),
  disabled: z.array(z.string()).max(50).default([]),
});
