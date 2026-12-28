/** 團體管理（佛光山別分院／道場）：前後台共用的欄位與工具 */
export const GROUP_COLUMNS = ['團體名稱', '郵遞區號（3+3）', '縣市', '地區', '地址'] as const;

export interface GroupInput { name: string; zip: string; city: string; district: string; address: string }

/** 縣市、地區統一用「臺」（與縣市選單一致），如 台北市 → 臺北市、台東市 → 臺東市 */
export const normGeo = (s: string): string => s.trim().replace(/台/g, '臺');

/** 郵遞區號：3 碼、5 碼或 3+3 共 6 碼數字 */
export const ZIP_RE = /^\d{3}(\d{2,3})?$/;

/** 依團體名稱產生固定的 id（同名團體重新匯入時沿用同一筆） */
export function groupId(name: string): string {
  let h = 0x811c9dc5;
  for (const ch of name.trim()) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0; }
  return `GP-${h.toString(36).toUpperCase().padStart(7, '0')}`;
}
