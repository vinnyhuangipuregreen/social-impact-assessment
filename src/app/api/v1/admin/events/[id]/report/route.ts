import { eventReportResponse } from '@/lib/event-report-download';

export const dynamic = 'force-dynamic';

/** 單一活動報表下載：總覽（每人 T0～T3 追蹤）＋各階段完整填答 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  return eventReportResponse(req, params.id);
}
