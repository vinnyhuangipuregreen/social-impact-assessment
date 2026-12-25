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
  group_start: string; group_end: string; active: boolean; shuttle: string; notes: string; sizes: string[]; has_image: boolean;
}

export const emptyMember = (): GroupMember => ({ branch_id: '', branch_code: '', branch_name: '', name: '', age: null, phone: '', title: '', shirt_size: '', shuttle: '' });
/** 空白列：沒有填任何欄位 */
export const isBlankMember = (m: GroupMember) => !m.branch_id && !m.branch_code && !m.name.trim() && m.age == null && !m.phone.trim() && !m.title && !m.shirt_size && !m.shuttle;
export const sizeOptions = (sizes: string[]) => [...sizes, NO_SHIRT];
