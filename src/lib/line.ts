/** LINE Messaging API 的 userId 格式：U + 32 位小寫十六進位 */
export function isValidLineUserId(id: string | null | undefined): boolean {
  return !!id && /^U[0-9a-f]{32}$/.test(id);
}

/** 開啟 LINE 官方帳號聊天室並預填訊息 */
export function lineOaMessageUrl(basicId: string, text: string): string {
  // LINE 官方格式：https://line.me/R/oaMessage/@basicid/?訊息（@ 需保留原字元，不可編碼）
  const id = basicId.trim().startsWith('@') ? basicId.trim() : `@${basicId.trim()}`;
  return `https://line.me/R/oaMessage/${id.replace(/[^@A-Za-z0-9_.-]/g, '')}/?${encodeURIComponent(text)}`;
}

export const BIND_PREFIX = '綁定';
export const BIND_RE = /綁定\s*[:：]?\s*([A-Z0-9]{6})/i;
