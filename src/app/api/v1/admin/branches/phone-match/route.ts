import { ok, handleError } from '@/lib/api';
import { findBranchIdsByPhone } from '@/services/branches';

export const dynamic = 'force-dynamic';

/** 以完整手機號碼比對現任聯絡人（雜湊比對，不回傳號碼本身） */
export async function GET(req: Request) {
  try {
    const phone = new URL(req.url).searchParams.get('phone') ?? '';
    return ok({ ids: await findBranchIdsByPhone(phone) });
  } catch (e) { return handleError(e); }
}
