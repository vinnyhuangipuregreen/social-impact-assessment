/** LINE Messaging API 的 userId 格式：U + 32 位小寫十六進位 */
export function isValidLineUserId(id: string | null | undefined): boolean {
  return !!id && /^U[0-9a-f]{32}$/.test(id);
}

/** 開啟 LINE 官方帳號聊天室並預填訊息 */
export function lineOaMessageUrl(basicId: string, text: string): string {
  return `https://line.me/R/oaMessage/${encodeURIComponent(basicId)}/?${encodeURIComponent(text)}`;
}

export const BIND_PREFIX = '綁定';
export const BIND_RE = /綁定\s*[:：]?\s*([A-Z0-9]{6})/i;
