/** 活動代碼：建立日期（台北）＋當日序號，例 20261222-0001 */
export const EVENT_ID_RE = /^\d{8}-\d{4}$/;

export function isEventId(s: string): boolean {
  return EVENT_ID_RE.test(s);
}

/** 資料庫的 UTC 時間（YYYY-MM-DD HH:MM:SS 或 ISO）→ 台北日期 YYYY-MM-DD */
export function taipeiDayOf(utc: string): string {
  const iso = utc.includes('T') ? utc : `${utc.replace(' ', 'T')}Z`;
  const d = new Date(new Date(iso).getTime() + 8 * 3600_000);
  return Number.isNaN(d.getTime()) ? new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
}
