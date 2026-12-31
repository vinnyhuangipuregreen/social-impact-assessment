import { z } from 'zod';
import { ok } from '@/lib/api';
import { createEventType, listEventTypes, reorderEventTypes } from '@/services/event-types';
import { typeFail } from '@/lib/event-types-api';

export const dynamic = 'force-dynamic';

/** 活動類型清單 */
export async function GET() {
  try { return ok({ types: await listEventTypes() }); } catch (e) { return typeFail(e); }
}

/** 新增活動類型（複製指定類型的問卷模板） */
export async function POST(req: Request) {
  try {
    const b = z.object({ label: z.string().max(200), copy_from: z.string().max(60) }).parse(await req.json());
    return ok({ types: await createEventType(b.label, b.copy_from) });
  } catch (e) { return typeFail(e); }
}

/** 調整順序 */
export async function PUT(req: Request) {
  try {
    const { keys } = z.object({ keys: z.array(z.string().max(60)).min(1).max(100) }).parse(await req.json());
    return ok({ types: await reorderEventTypes(keys) });
  } catch (e) { return typeFail(e); }
}
