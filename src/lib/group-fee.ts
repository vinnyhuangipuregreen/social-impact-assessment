/** 督導區團報「植樹功德金」：匯款帳號格式與單筆金額（前後台共用） */
export const FEE_DATE_TOKEN = '{活動日期}';
export const FEE_REGION_TOKEN = '{督導區代碼}';
export interface GroupFee { format: string; unit: number }
export const DEFAULT_GROUP_FEE: GroupFee = { format: `8171${FEE_DATE_TOKEN}${FEE_REGION_TOKEN}`, unit: 1500 };

/** 活動日期轉民國年月日 7 碼：2027-04-25 → 1160425 */
export function rocDate7(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate ?? '');
  if (!m) return '';
  return `${String(Number(m[1]) - 1911).padStart(3, '0')}${m[2]}${m[3]}`;
}

/** 督導區代碼取數字 3 碼：SZ070 → 070 */
export function regionDigits3(code: string): string {
  const d = (code ?? '').replace(/\D/g, '');
  return d ? d.slice(-3).padStart(3, '0') : '';
}

/** 依格式產生匯款帳號：8171{活動日期}{督導區代碼} → 81711160425070 */
export function buildAccount(format: string, eventDate: string, regionCode: string): string {
  return format.split(FEE_DATE_TOKEN).join(rocDate7(eventDate)).split(FEE_REGION_TOKEN).join(regionDigits3(regionCode));
}

/** 檢查帳號格式：只能是數字與兩個代入欄位，且兩個代入欄位都要有 */
export function checkFeeFormat(format: string): string {
  const f = format.trim();
  if (!f) return '請輸入帳號格式';
  if (!f.includes(FEE_DATE_TOKEN) || !f.includes(FEE_REGION_TOKEN)) return `帳號格式需包含 ${FEE_DATE_TOKEN} 與 ${FEE_REGION_TOKEN}`;
  const rest = f.split(FEE_DATE_TOKEN).join('').split(FEE_REGION_TOKEN).join('');
  if (!/^\d*$/.test(rest)) return `帳號格式除了 ${FEE_DATE_TOKEN}、${FEE_REGION_TOKEN} 以外只能是數字`;
  if (buildAccount(f, '2027-04-25', 'SZ070').length > 30) return '帳號太長（30 碼以內）';
  return '';
}

export function checkFeeUnit(unit: number): string {
  if (!Number.isInteger(unit) || unit < 0 || unit > 1_000_000) return '植樹功德金（單筆）需為 0～1,000,000 的整數';
  return '';
}
