import { fail } from '@/lib/api';
import { ownBranchEvent } from '@/lib/branch-event';
import { eventReportResponse } from '@/lib/event-report-download';

export const dynamic = 'force-dynamic';

/** 分會籌備專區：下載自己分會活動的報表（內容同後台活動報表） */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const own = await ownBranchEvent(params.id);
  if (!own) return fail(404, 'NOT_FOUND', '找不到這個活動，或不是本分會的活動');
  return eventReportResponse(req, own.id, own.session.code);
}
