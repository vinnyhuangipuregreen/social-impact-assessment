import { ok, handleError } from '@/lib/api';
import { sroiConfigZ } from '@/lib/sroi-api';
import { getSroiVersion, listSroiVersions, saveConfig } from '@/services/sroi';
import type { SroiConfig } from '@/lib/sroi-config';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [v, versions] = await Promise.all([getSroiVersion(), listSroiVersions(50)]);
    return ok({ version: v.id, config: v.config, versions });
  } catch (e) { return handleError(e); }
}

/** 儲存新版本（須填變更原因）；回傳變更項目數與受影響的問卷模板、活動數 */
export async function PUT(req: Request) {
  try {
    const body = z.object({ config: sroiConfigZ, reason: z.string().max(300).default('') }).parse(await req.json());
    return ok(await saveConfig(body.config as unknown as SroiConfig, 'admin', body.reason));
  } catch (e) { return handleError(e); }
}
