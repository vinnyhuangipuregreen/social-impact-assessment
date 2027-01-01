import { DEFAULT_GLOBAL, DEFAULT_INDICATORS, DEFAULT_TYPE_SETTINGS, type SroiConfig, type SroiTypeSetting } from '@/lib/sroi-config';
import { DEFAULT_QUESTION_MAPPING } from '@/lib/sroi-default-mapping';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** 活動類型的預設設定：依來源類型（base_key）複製；未知類型取基本 6 項、上限 1 年 */
export function defaultTypeSetting(baseKey: string): SroiTypeSetting {
  return clone(DEFAULT_TYPE_SETTINGS[baseKey] ?? { capYears: 1, indicators: ['A1', 'A2', 'A3', 'A4', 'A5', 'CIVIC'] });
}

/** 第 1 版設定（依《問卷參數設定_SROI選項運算邏輯_20270101.xlsx》） */
export function defaultSroiConfig(types: { key: string; base_key: string }[]): SroiConfig {
  const t: Record<string, SroiTypeSetting> = {};
  for (const x of types) t[x.key] = defaultTypeSetting(x.base_key || x.key);
  for (const [k, v] of Object.entries(DEFAULT_TYPE_SETTINGS)) if (!t[k]) t[k] = clone(v);
  return { global: clone(DEFAULT_GLOBAL), indicators: clone(DEFAULT_INDICATORS), types: t, mappings: clone(DEFAULT_QUESTION_MAPPING) };
}
