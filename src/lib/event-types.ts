import type { EventPhase, Role, Stage } from './types';

/** 活動類型（前後台共用同一份清單；新增類型只需在此加入並建立 8 份問卷模板） */
export const EVENT_TYPE_LIST = [
  { key: 'vegrun', label: 'VEGRUN 復蔬公益路跑', templateId: 'TPL-VEGRUN' },
  { key: 'earthday', label: '世界地球日 × 森林覺醒', templateId: 'TPL-EARTHDAY' },
  { key: 'greenfood', label: '綠・蔬食評鑑指南', templateId: 'TPL-GREENFOOD' },
] as const;

export type EventTypeKey = (typeof EVENT_TYPE_LIST)[number]['key'];
export const EVENT_TYPE_KEYS = EVENT_TYPE_LIST.map((t) => t.key) as EventTypeKey[];
export const EVENT_TYPE_LABEL = Object.fromEntries(EVENT_TYPE_LIST.map((t) => [t.key, t.label])) as Record<EventTypeKey, string>;

export function typeByLabel(label: string) {
  return EVENT_TYPE_LIST.find((t) => t.label === label) ?? null;
}
export function typeByKey(key: string) {
  return EVENT_TYPE_LIST.find((t) => t.key === key) ?? null;
}

/** 活動狀態（問卷週期）：前 4 項各對應一份問卷，已結案為活動成果報表 */
export const CYCLE_LABEL: Record<Stage, string> = {
  T0: '籌備報名（基線問卷）',
  T1: '活動進行（活動進行問卷）',
  T2: '3個月追蹤（3個月追蹤問卷）',
  T3: '6個月追蹤（6個月追蹤問卷）',
};
export const PHASE_CYCLE_OPTIONS: { phase: EventPhase; label: string }[] = [
  { phase: 'preparing', label: '籌備報名（基線問卷）' },
  { phase: 'live', label: '活動進行（活動進行問卷）' },
  { phase: 'followup3', label: '3個月追蹤（3個月追蹤問卷）' },
  { phase: 'followup6', label: '6個月追蹤（6個月追蹤問卷）' },
  { phase: 'closed', label: '已結案（活動成果報表）' },
];

/** 身分角色 */
export const ROLE_OPTIONS: { role: Role; label: string }[] = [
  { role: 'general', label: '一般參加者' },
  { role: 'cadre', label: '佛光山幹部' },
];
