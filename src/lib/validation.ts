import { isValidDistrict } from './tw-geo';
import { z } from 'zod';
import { EVENT_TYPES } from './types';

const question = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_]+$/, '題目代碼僅限英數與底線').min(1).max(40),
  type: z.enum(['single', 'multi', 'scale', 'text', 'number']),
  label: z.string().min(1, '題目文字不可空白').max(300),
  help: z.string().max(300).optional(),
  required: z.boolean().optional(),
  options: z.array(z.string().min(1).max(100)).max(20).optional(),
  dimension: z.string().max(40).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().max(20).optional(),
}).superRefine((q, ctx) => {
  if ((q.type === 'single' || q.type === 'multi') && (!q.options || q.options.length < 2))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `「${q.label}」為選擇題，至少需要 2 個選項` });
});

const stageQ = z.object({ common: z.array(question), general: z.array(question), cadre: z.array(question) });

export const templateSchemaZ = z.object({
  dimensions: z.array(z.object({ key: z.string().regex(/^[a-z0-9_]+$/), label: z.string().min(1) })).min(1),
  stages: z.object({ T0: stageQ, T1: stageQ, T2: stageQ, T3: stageQ }),
}).superRefine((s, ctx) => {
  for (const [stage, sq] of Object.entries(s.stages)) {
    const ids = [...sq.common, ...sq.general, ...sq.cadre].map((q) => q.id);
    const dup = ids.find((id, i) => ids.indexOf(id) !== i);
    if (dup) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${stage} 題目代碼重複：${dup}` });
  }
});

export const templateMetaZ = z.object({
  name: z.string().min(1).max(60),
  year: z.number().int().min(2000).max(2100),
  description: z.string().max(300).default(''),
  active: z.boolean().default(true),
});

const eventBaseZ = z.object({
  name: z.string().trim().min(2, '請輸入活動名稱').max(60),
  type: z.string().trim().min(1, '請選擇活動類型').max(30),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式錯誤'),
  expected_count: z.coerce.number().int().min(1, '預估人數至少 1 人').max(100000),
  budget: z.coerce.number().int().min(0).max(100_000_000).default(0),
  city: z.string().trim().min(1, '請選擇活動縣市').max(10),
  district: z.string().trim().min(1, '請選擇活動地區').max(10),
  description: z.string().trim().max(2000, '活動內容最多 2000 字').default(''),
  /** 由活動類型自動決定；只有舊活動沿用舊模板時才會帶入 */
  template_id: z.string().default(''),
});
const geoOk = (v: { city: string; district: string }) => isValidDistrict(v.city, v.district);
/** 活動類型是否存在改由伺服器依後台「參數設定」檢查（isEventType） */
export const eventCreateZ = eventBaseZ.refine(geoOk, { message: '地區不屬於所選縣市', path: ['district'] });
/** 後台新增／修改活動：可指定分會 */
export const eventAdminZ = eventBaseZ.extend({ branch_id: z.string().min(1, '請選擇分會') })
  .refine(geoOk, { message: '地區不屬於所選縣市', path: ['district'] });

/** 後台新增／修改督導區活動：活動資訊＋團報設定 */
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '請選擇日期');
export const regionEventZ = eventBaseZ.extend({
  /** 督導區活動：活動投入資源為必填（用於計算 SROI） */
  budget: z.coerce.number({ invalid_type_error: '請輸入活動投入資源' }).int('請輸入整數金額').min(1, '請輸入活動投入資源（須大於 0）').max(100_000_000),
  group_start: ymd, group_end: ymd,
  group_active: z.boolean().default(true),
  shuttle: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(4000, '團報須知最多 4000 字').default(''),
  /** 是否需要活動服；尺寸改在「參數設定」→「活動服尺寸」依活動類型設定 */
  need_shirt: z.boolean({ required_error: '請選擇是否需要活動服', invalid_type_error: '請選擇是否需要活動服' }),
  /** 是否需要功德金；帳號格式與金額在「參數設定」→「功德金」依活動類型設定 */
  need_fee: z.boolean({ required_error: '請選擇是否需要功德金', invalid_type_error: '請選擇是否需要功德金' }),
}).refine(geoOk, { message: '地區不屬於所選縣市', path: ['district'] })
  .refine((v) => v.group_start <= v.group_end, { message: '結束日期不可早於開始日期', path: ['group_end'] });

export const groupMemberZ = z.object({
  branch_id: z.string().max(40).default(''), branch_code: z.string().max(10).default(''), branch_name: z.string().max(40).default(''),
  name: z.string().max(30).default(''), age: z.preprocess((v) => (v === '' || v === undefined ? null : typeof v === 'string' ? Number(v) : v), z.union([z.number().int().min(0).max(120), z.null()])).default(null), phone: z.string().max(20).default(''),
  title: z.string().max(20).default(''), shirt_size: z.string().max(30).default(''), shuttle: z.string().max(10).default(''),
});
export const groupRegZ = z.object({
  leader_name: z.string().max(30).default(''), leader_email: z.string().max(120).default(''), leader_phone: z.string().max(30).default(''),
  temple: z.string().max(60).default(''), temple_city: z.string().max(10).default(''), temple_district: z.string().max(10).default(''),
  temple_address: z.string().max(120).default(''), members: z.array(groupMemberZ).max(600),
});

export const sroiParamsZ = z.object({
  dimensions: z.array(z.object({ key: z.string(), label: z.string().min(1), weight: z.number().min(0).max(10), proxy: z.number().min(0).max(10_000_000) })).min(1),
  deadweight: z.number().min(0).max(100),
  displacement: z.number().min(0).max(100),
  attribution: z.number().min(0).max(100),
  dropoff: z.number().min(0).max(100),
  durationYears: z.number().int().min(1).max(10),
  improveThreshold: z.number().min(0).max(4),
  defaultCostPerPerson: z.number().min(0).max(1_000_000),
  note: z.string().max(500).default(''),
});

export const submitZ = z.object({
  phone: z.string().max(20).optional().default(''),
  /** LINE 推播連結帶入的邀請憑證（有它就不必輸入手機號碼） */
  invite: z.string().max(600).optional(),
  /** 搭配 invite：參加者在 LINE 連結中修改了手機號碼或參與身分，連同基線（T0）資料一起更新 */
  change_identity: z.boolean().optional(),
  name: z.string().trim().max(30).optional().default(''),
  role: z.enum(['general', 'cadre']),
  is_fgs: z.boolean().default(false),
  supervisor_area: z.string().max(30).optional().default(''),
  fgs_branch: z.string().max(30).optional().default(''),
  consent: z.boolean().optional(),
  answers: z.record(z.union([z.string(), z.number(), z.array(z.string())])),
});

export const EVENT_TYPE_OPTIONS = EVENT_TYPES;

export const branchInfoZ = z.object({
  name: z.string().trim().min(2, '請輸入分會名稱').max(30),
  region_id: z.string().min(1, '請選擇督導區'),
  verify_status: z.enum(['原有資料', '公開紀錄', '推定']).default('原有資料'),
  discrepancy: z.string().trim().max(100).default(''),
  alt_name: z.string().trim().max(50).default(''),
  basis: z.string().trim().max(500).default(''),
  source_url: z.string().trim().max(500).default(''),
  refs: z.array(z.string().trim().url('參考連結格式不正確').max(1000)).max(6).default([]),
  note: z.string().trim().max(300).default(''),
  active: z.boolean().default(true),
});
