import type { GroupFee } from './group-fee';
/** 督導區團報：共用常數與型別（前台、後台、伺服器共用；選項同「團報名單.xlsx」的下拉選單） */
export const GROUP_TITLES = ['法師', '會長/團長', '副會長/團長', '秘書', '財務', '幹部', '會員', '佛光之友', '督導', '督導長'] as const;
export const GROUP_SHUTTLE = ['需要', '不需要'] as const;
export const DEFAULT_SIZES = ['S', 'M', 'L', 'XL', '2L', '3L', '4L', '5L'] as const;
/** 活動服尺寸選單最後固定加上這一項 */
export const NO_SHIRT = '不需要(已經有活動服)';
export const DEFAULT_ROWS = 25;
export const MAX_MEMBERS = 500;

export interface GroupMember {
  branch_id: string; branch_code: string; branch_name: string; name: string; age: number | null;
  phone: string; title: string; shirt_size: string; shuttle: string;
}
export interface GroupRegInput {
  leader_name: string; leader_email: string; leader_phone: string; temple: string;
  temple_city: string; temple_district: string; temple_address: string; members: GroupMember[];
}
export interface RegionEventInfo {
  group_start: string; group_end: string; active: boolean; shuttle: string; notes: string;
  /** 是否需要活動服；需要時尺寸與參考圖來自「參數設定」→「活動服尺寸」該活動類型的設定 */
  /** 是否需要功德金；需要時帳號格式與單筆金額來自「參數設定」→「功德金」該活動類型的設定（未設定為 null） */
  need_fee: boolean; fee: GroupFee | null;
  need_shirt: boolean; sizes: string[]; has_image: boolean; sizes_configured: boolean; type_key: string; image_v: string;
}

export const emptyMember = (): GroupMember => ({ branch_id: '', branch_code: '', branch_name: '', name: '', age: null, phone: '', title: '', shirt_size: '', shuttle: '' });
/** 空白列：沒有填任何欄位 */
export const isBlankMember = (m: GroupMember) => !m.branch_id && !m.branch_code && !m.name.trim() && m.age == null && !m.phone.trim() && !m.title && !m.shirt_size && !m.shuttle;
export const sizeOptions = (sizes: string[]) => [...sizes, NO_SHIRT];

/** 團報表單「所屬別分院」的選項（來源：後台團體管理）；mine＝本督導區有分會隸屬這個團體 */
export interface TempleOption { name: string; zip: string; city: string; district: string; address: string; mine: boolean }

/** 道場地址欄只放路名門牌：去掉開頭重複的縣市、地區（台／臺皆可） */
export function streetOf(t: { city: string; district: string; address: string }): string {
  let a = t.address.trim();
  const v = (s: string) => [s, s.replace(/臺/g, '台')];
  for (const c of v(t.city)) if (c && a.startsWith(c)) { a = a.slice(c.length); break; }
  for (const d of v(t.district)) if (d && a.startsWith(d)) { a = a.slice(d.length); break; }
  return a.trim() || t.address.trim();
}

/** 團報名單一列的 7 個欄位：全部填寫才算完整名單（列入人數與金額） */
export const MEMBER_FIELDS: { key: keyof GroupMember; label: string }[] = [
  { key: 'branch_id', label: '分會' }, { key: 'name', label: '姓名' }, { key: 'age', label: '年齡' }, { key: 'phone', label: '手機號碼' },
  { key: 'title', label: '佛光會職稱' }, { key: 'shirt_size', label: '活動服尺寸' }, { key: 'shuttle', label: '是否需要接駁' },
];
const filledField = (m: GroupMember, k: keyof GroupMember): boolean => {
  if (k === 'branch_id') return !!(m.branch_id || m.branch_code);
  if (k === 'age') return m.age != null && !Number.isNaN(m.age);
  return !!String(m[k] ?? '').trim();
};
/** 有填寫但尚未填完的欄位名稱 */
/** 尚未填寫的欄位；不需要活動服的活動不檢查「活動服尺寸」 */
export const missingFields = (m: GroupMember, shirt = true): string[] => (isBlankMember(m) ? [] : MEMBER_FIELDS.filter((f) => (shirt || f.key !== 'shirt_size') && !filledField(m, f.key)).map((f) => f.label));
export const isCompleteMember = (m: GroupMember, shirt = true): boolean => !isBlankMember(m) && missingFields(m, shirt).length === 0;
/** 檢核提示：序號3的「姓名、年齡」欄位尚未填寫 */
export const missingMessage = (seq: number, fields: string[]) => `序號${seq}的「${fields.join('、')}」欄位尚未填寫`;
