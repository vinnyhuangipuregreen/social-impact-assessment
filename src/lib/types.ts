import { activeLifecycle, phaseLabel, stageDesc } from './lifecycle';
// ───────── 核心領域型別 ─────────
export type Stage = 'T0' | 'T1' | 'T2' | 'T3';
export const STAGES: Stage[] = ['T0', 'T1', 'T2', 'T3'];
export type Role = 'general' | 'cadre';

export interface StageMeta { label: string; short: string; desc: string; offsetDays: number }

function stageMeta(s: Stage): StageMeta {
  const st = activeLifecycle().stages[s];
  return { label: `${s} ${st.name}`, short: st.short, desc: stageDesc(s), offsetDays: st.open ?? 0 };
}

/** 各階段名稱與說明：依後台「問卷週期設定」即時產生 */
export const STAGE_META: Record<Stage, StageMeta> = {
  get T0() { return stageMeta('T0'); },
  get T1() { return stageMeta('T1'); },
  get T2() { return stageMeta('T2'); },
  get T3() { return stageMeta('T3'); },
};

export const ROLE_LABEL: Record<Role, string> = { general: '一般參加者', cadre: '佛光山幹部' };

/** 活動類型：前後台統一使用 event-types.ts 的清單 */
export const EVENT_TYPES = ['VEGRUN 復蔬公益路跑', '世界地球日 × 森林覺醒', '綠・蔬食評鑑指南'] as const;

export type QuestionType = 'single' | 'multi' | 'scale' | 'text' | 'number';
export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  single: '單選', multi: '多選', scale: '量表 1-5 分', text: '開放文字', number: '數值',
};

export interface Question {
  id: string;
  type: QuestionType;
  label: string;
  help?: string;
  required?: boolean;
  options?: string[];
  /** 量表題對應的影響力向度（用於 SROI） */
  dimension?: string;
  min?: number;
  max?: number;
  unit?: string;
}

export interface StageQuestions { common: Question[]; general: Question[]; cadre: Question[] }

export interface TemplateSchema {
  dimensions: { key: string; label: string }[];
  stages: Record<Stage, StageQuestions>;
}

export interface Template {
  event_type?: string | null;
  id: string; name: string; year: number; description: string;
  active: boolean; schema: TemplateSchema; created_at: string; updated_at: string;
}

export interface Region { id: string; code: string; name: string }
export interface Branch {
  id: string; code: string; name: string; region_id: string; region_name?: string;
  contact_name: string; contact_phone_masked: string; active: boolean; created_at: string;
}

export type EventPhase = 'preparing' | 'live' | 'followup3' | 'followup6' | 'closed';
export const PHASE_LABEL: Record<EventPhase, string> = {
  get preparing() { return phaseLabel('preparing'); },
  get live() { return phaseLabel('live'); },
  get followup3() { return phaseLabel('followup3'); },
  get followup6() { return phaseLabel('followup6'); },
  get closed() { return phaseLabel('closed'); },
};

export interface SiaEvent {
  id: string; branch_id: string; branch_code?: string; branch_name?: string; region_name?: string;
  /** 活動範圍：branch＝分會活動、region＝督導區活動（總會建立，開放各督導區團報） */
  scope?: 'branch' | 'region';
  name: string; type: string; event_date: string; expected_count: number; budget: number;
  location: string; city: string; district: string; description: string; lifecycle_version?: number; legacy_id?: string | null;
  template_id: string; template_name?: string; created_at: string;
}

export interface Participant {
  id: string; phone_hash: string; phone_masked: string; name: string;
  is_fgs: boolean; supervisor_area: string; fgs_branch: string; line_user_id: string | null;
}

export type Answers = Record<string, string | number | string[]>;

export interface ResponseRow {
  id: string; event_id: string; participant_id: string; stage: Stage; role: Role;
  answers: Answers; dim_scores: Record<string, number>; submitted_at: string;
}

export interface SroiDimensionParam { key: string; label: string; weight: number; proxy: number }
export interface SroiParams {
  dimensions: SroiDimensionParam[];
  deadweight: number;     // %
  displacement: number;   // %
  attribution: number;    // %
  dropoff: number;        // %（每年衰減）
  durationYears: number;
  improveThreshold: number; // 分數提升門檻
  defaultCostPerPerson: number; // 活動未填預算時的每人投入
  note: string;
}

export type NotifyDriverName = 'mock' | 'webhook' | 'line';
export interface NotificationRow {
  id: string; event_id: string; event_name?: string; participant_id: string; phone_masked?: string;
  stage: Stage; channel: string; status: 'pending' | 'sent' | 'failed' | 'skipped';
  scheduled_at: string; sent_at: string | null; payload: string; error: string | null;
  send_count?: number; participant_name?: string; is_fgs?: number; fgs_branch?: string; supervisor_area?: string;
  line_bound?: number;
  /** 此階段問卷是否仍未開放（未開放時不可發送） */
  stage_locked?: number; opens_on?: string | null;
  /** 重新綁定通知用：此活動目前可開啟的問卷階段（都未開放時為下一個開放的階段與日期） */
  rebind_stage?: Stage | null; rebind_opens_on?: string | null;
  /** 一次只推播一個階段：正在等待參加者先填寫的前一階段 */
  waiting_for?: Stage | null;
}
