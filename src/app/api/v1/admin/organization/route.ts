import { z } from 'zod';
import { ok, handleError } from '@/lib/api';
import { createOrgBranch, listOrganization, listOrgRegions } from '@/services/organization';
import { audit } from '@/services/settings';
import { branchInfoZ } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  return ok({ regions: await listOrgRegions(), branches: await listOrganization({ includeInactive: true }) });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const code = z.string().trim().toUpperCase().regex(/^[A-Z]\d{3}$/, '分會代碼格式為英文字母 + 3 位數字，如 A101').parse(body.code);
    const info = branchInfoZ.parse(body);
    await createOrgBranch(code, info);
    await audit('admin', 'org.branch.create', code, info.name);
    return ok({ code }, { status: 201 });
  } catch (e) { return handleError(e); }
}
