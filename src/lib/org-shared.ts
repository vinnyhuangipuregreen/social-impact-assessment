/** 組織共用常數與 CSV 解析（前後端皆可用，不含 575 筆組織資料） */
/** 分會組織主檔（來源：organization.csv，格式：[督導區][分會代碼][分會名稱] + 核對資訊） */
export interface OrgRow {
  region: string;
  code: string;
  name: string;
  status: string;      // 督導區核對狀態：原有資料／公開紀錄／推定
  discrepancy: string; // 原始歧異區別
  altName: string;     // 培訓表不同名稱
  basis: string;       // 補入依據
  source: string;      // 分會代碼與名稱來源
  refs: string[];      // 督導區參考 1~4
}



export const VERIFY_STATUSES = ['原有資料', '公開紀錄', '推定'] as const;

export const VERIFY_TONE: Record<string, string> = {
  原有資料: 'bg-sprout-50 text-sprout-700',
  公開紀錄: 'bg-gold-50 text-gold-700',
  推定: 'bg-red-50 text-red-700',
};

export const BRANCH_CODE_RE = /^[A-Z]\d{3}$/;

export function branchLabel(code?: string | null, name?: string | null): string {
  return [code, name].filter(Boolean).join(' ');
}

/** 解析組織 CSV（支援雙引號欄位與 BOM），欄位名稱與 organization.csv 相同 */
export function parseOrgCsv(text: string): { rows: OrgRow[]; errors: string[] } {
  const records: string[][] = [];
  let cur: string[] = [], field = '', q = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { cur.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      cur.push(field); field = '';
      if (cur.some((x) => x.trim())) records.push(cur);
      cur = [];
    } else field += c;
  }
  cur.push(field);
  if (cur.some((x) => x.trim())) records.push(cur);
  if (!records.length) return { rows: [], errors: ['檔案是空的'] };
  const head = records[0].map((h) => h.trim());
  const idx = (n: string) => head.indexOf(n);
  const iR = idx('督導區'), iC = idx('分會代碼'), iN = idx('分會名稱');
  if (iR < 0 || iC < 0 || iN < 0) return { rows: [], errors: ['缺少必要欄位：督導區、分會代碼、分會名稱'] };
  const get = (r: string[], n: string) => (idx(n) >= 0 ? (r[idx(n)] ?? '').trim() : '');
  const rows: OrgRow[] = [];
  const errors: string[] = [];
  const codes = new Set<string>();
  records.slice(1).forEach((r, k) => {
    const line = k + 2;
    const code = (r[iC] ?? '').trim().toUpperCase();
    const name = (r[iN] ?? '').trim();
    const region = (r[iR] ?? '').trim();
    if (!code && !name) return;
    if (!BRANCH_CODE_RE.test(code)) { errors.push(`第 ${line} 列：分會代碼「${code}」格式不正確（應為英文字母 + 3 位數字，如 A101）`); return; }
    if (!name || !region) { errors.push(`第 ${line} 列：督導區與分會名稱不可空白`); return; }
    if (codes.has(code)) { errors.push(`第 ${line} 列：分會代碼 ${code} 重複`); return; }
    codes.add(code);
    rows.push({
      region, code, name, status: get(r, '督導區核對狀態') || '原有資料', discrepancy: get(r, '原始歧異區別'),
      altName: get(r, '培訓表不同名稱'), basis: get(r, '補入依據'), source: get(r, '分會代碼與名稱來源'),
      refs: ['督導區參考1', '督導區參考2', '督導區參考3', '督導區參考4'].map((n) => get(r, n)).filter(Boolean),
    });
  });
  return { rows, errors };
}

export const ORG_CSV_HEADER = ['督導區', '分會代碼', '分會名稱', '督導區核對狀態', '原始歧異區別', '培訓表不同名稱', '補入依據', '分會代碼與名稱來源', '督導區參考1', '督導區參考2', '督導區參考3', '督導區參考4'];
