import { ok, handleError } from '@/lib/api';
import { sroiConfigZ } from '@/lib/sroi-api';
import { previewConfig } from '@/services/sroi';
import type { SroiConfig } from '@/lib/sroi-config';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

/** 變更預覽：列出變更項目、受影響的問卷模板題目，以及各活動調整前後的 SROI */
export async function POST(req: Request) {
  try {
    const body = z.object({ config: sroiConfigZ }).parse(await req.json());
    return ok(await previewConfig(body.config as unknown as SroiConfig));
  } catch (e) { return handleError(e); }
}
