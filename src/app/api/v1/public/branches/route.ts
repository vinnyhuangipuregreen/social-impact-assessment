import { ok, fail } from '@/lib/api';
import { findPublicBranch } from '@/services/organization';

export const dynamic = 'force-dynamic';

/** 前台查詢單一分會的公開資訊（代碼 → 名稱、督導區） */
export async function GET(req: Request) {
  const code = (new URL(req.url).searchParams.get('code') ?? '').trim().toUpperCase();
  if (!/^[A-Z]\d{3}$/.test(code)) return fail(400, 'INVALID', '分會代碼格式為英文字母 + 3 位數字，如 A101');
  const b = await findPublicBranch(code);
  return b ? ok({ code: b.code, name: b.name, region: b.region, loginEnabled: Number(b.login_enabled) === 1 }) : fail(404, 'NOT_FOUND', '查無此分會代碼');
}
