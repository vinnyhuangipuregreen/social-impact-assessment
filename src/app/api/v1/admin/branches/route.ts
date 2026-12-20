import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { createBranch, listBranches, listRegions } from '@/services/branches';
import { audit } from '@/services/settings';
import { normalizePhone } from '@/lib/util';

export const dynamic = 'force-dynamic';

export async function GET() {
  return ok({ regions: await listRegions(), branches: await listBranches() });
}

export async function POST(req: Request) {
  try {
    const input = z.object({
      code: z.string().trim().toUpperCase().regex(/^[A-Z]\d{3}$/, '分會代碼格式為英文字母 + 3 位數字，如 A101'),
      name: z.string().trim().min(2).max(30),
      region_id: z.string().min(1, '請選擇督導區'),
      contact_name: z.string().trim().max(20).default(''),
      contact_phone: z.string().trim().max(20).default('').refine((v) => !v || !!normalizePhone(v), '聯絡人手機格式不正確'),
    }).parse(await req.json());
    const pin = await createBranch(input);
    await audit('admin', 'branch.create', input.code.toUpperCase(), input.name);
    return ok({ pin }, { status: 201 });
  } catch (e) { return handleError(e); }
}
