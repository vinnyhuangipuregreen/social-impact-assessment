// 共用工具（前後端皆可用，不依賴 Node API）

export const TZ = 'Asia/Taipei';

/** 取得台北時區的 YYYY-MM-DD */
export function taipeiDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDays(a: string, b: string): number {
  const pa = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const pb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((pa - pb) / 86400000);
}

/** 台北時間某日 08:00 的 ISO 字串（推播排程時間） */
export function taipeiMorningIso(ymd: string, hour = 9): string {
  return new Date(`${ymd}T${String(hour).padStart(2, '0')}:00:00+08:00`).toISOString();
}

export function fmtDate(ymd: string): string {
  if (!ymd) return '';
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${y}/${m}/${d}`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.includes('T') || iso.endsWith('Z') ? iso : iso.replace(' ', 'T') + 'Z');
  // 自行組字串：Node 與瀏覽器的 Intl 會在日期與時間之間放不同的空白字元，直接用 format() 會造成畫面水合不一致
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}`;
}

export function fmtNum(n: number, digits = 0): string {
  return new Intl.NumberFormat('zh-TW', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
}

/** 比率（0～1）轉百分比文字：不到 1% 時顯示小數點後兩位（如 0.33%），其餘取整數（如 80%） */
export function fmtPct(rate: number): string {
  const v = (Number.isFinite(rate) ? rate : 0) * 100;
  if (v > 0 && v < 1) return `${v.toFixed(2)}%`;
  return `${fmtNum(v)}%`;
}

export function fmtMoney(n: number): string {
  return 'NT$ ' + fmtNum(Math.round(n));
}

export function pct(n: number, digits = 0): string {
  return `${fmtNum(n * 100, digits)}%`;
}

/** 台灣手機號碼正規化：09xxxxxxxx；支援 +886 / 886 / 含分隔符號 */
export function normalizePhone(raw: string): string | null {
  let s = (raw || '').replace(/[\s\-().]/g, '');
  if (s.startsWith('+886')) s = '0' + s.slice(4);
  else if (s.startsWith('886') && s.length === 12) s = '0' + s.slice(3);
  return /^09\d{8}$/.test(s) ? s : null;
}

/** 遮罩：0912-***-678 */
export function maskPhone(phone: string): string {
  const p = normalizePhone(phone) ?? phone;
  if (p.length !== 10) return '****';
  return `${p.slice(0, 4)}-***-${p.slice(7)}`;
}

export function maskName(name: string): string {
  if (!name) return '';
  if (name.length <= 1) return name;
  if (name.length === 2) return name[0] + '○';
  return name[0] + '○'.repeat(name.length - 2) + name[name.length - 1];
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function shortId(prefix = '', len = 8): string {
  const bytes = new Uint8Array(len);
  globalThis.crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += ALPHA[b % ALPHA.length];
  return prefix ? `${prefix}-${s}` : s;
}

export function cn(...xs: (string | false | null | undefined)[]): string {
  return xs.filter(Boolean).join(' ');
}

export function safeJson<T>(s: unknown, fallback: T): T {
  if (typeof s !== 'string') return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

// ── 名稱排序（督導區、分會）：依名稱排序，「第一區」「第二分會」等國字編號依數字大小（一、二、三…十） ──
const ZH_DIGIT: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function zhNum(t: string): number {
  if (t === '十') return 10;
  if (t.startsWith('十')) return 10 + (ZH_DIGIT[t[1]] ?? 0);
  if (t.length >= 2 && t[1] === '十') return (ZH_DIGIT[t[0]] ?? 0) * 10 + (ZH_DIGIT[t[2]] ?? 0);
  return ZH_DIGIT[t] ?? 0;
}
/** 排序鍵：「北市南第一區」→「北市南第001區」、「士林第十二分會」→「士林第012分會」 */
export function regionSortKey(name: string): string {
  return name.replace(/第([一二三四五六七八九十]+)/g, (_, n: string) => `第${String(zhNum(n)).padStart(3, '0')}`)
    .replace(/\d+/g, (d) => d.padStart(3, '0'));
}
export function compareRegionName(a: string, b: string): number {
  return regionSortKey(a).localeCompare(regionSortKey(b), 'zh-Hant-TW');
}
