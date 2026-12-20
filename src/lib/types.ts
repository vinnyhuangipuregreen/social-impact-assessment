// ───────── 核心領域型別 ─────────
export type Stage = 'T0' | 'T1' | 'T2' | 'T3';
export const STAGES: Stage[] = ['T0', 'T1', 'T2', 'T3'];
export type Role = 'general' | 'cadre';

export const STAGE_META: Record<Stage, { label: string; short: string; desc: string; offsetDays: number }> = {
  T0: { label: 'T0 基線問卷', short: '基線', desc: '併入報名表，報名即填寫', offsetDays: 0 },
  T1: { label: 'T1 活動當下問卷', short: '活動當下', desc: '活動當天解鎖，現場掃 QR Code', offsetDays: 0 },
  T2: { label: 'T2 三個月追蹤', short: '3 個月', desc: '活動後 90 天解鎖，推播通知', offsetDays: 90 },
  T3: { label: 'T3 六個月追蹤', short: '6 個月', desc: '活動後 180 天解鎖，推播通知', offsetDays: 180 },
};

export const ROLE_LABEL: Record<Role, string> = { general: '一般參加者', cadre: '幹部' };

export const EVENT_TYPES = ['公益路跑', '環保講座', '社區關懷', '淨灘淨山', '樂齡學習', '志工培訓', '其他'] as const;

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
  preparing: '籌備報名中', live: '活動進行中', followup3: '3 個月追蹤中', followup6: '6 個月追蹤中', closed: '已結案',
};

export interface SiaEvent {
  id: string; branch_id: string; branch_code?: string; branch_name?: string; region_name?: string;
  name: string; type: string; event_date: string; expected_count: number; budget: number;
  location: string; city: string; district: string; description: string;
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
}
