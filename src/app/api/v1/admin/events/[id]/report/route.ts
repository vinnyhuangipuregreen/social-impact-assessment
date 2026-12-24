import { fail } from '@/lib/api';
import { BIND_LABEL, getEventReport } from '@/services/event-admin';
import { toCsv, toXlsx, type Sheet } from '@/services/export';
import { audit } from '@/services/settings';
import { ROLE_LABEL, STAGES, STAGE_META, stageCode } from '@/lib/types';
import { fmtDateTime, taipeiDate } from '@/lib/util';
import { questionsFor } from '@/lib/scoring';

export const dynamic = 'force-dynamic';

/** 單一活動報表下載：總覽（每人 T0～T3 追蹤）＋各階段完整填答 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const rep = await getEventReport(params.id);
  if (!rep) return fail(404, 'NOT_FOUND', '找不到活動');
  const format = new URL(req.url).searchParams.get('format') === 'csv' ? 'csv' : 'xlsx';
  const { event, schema, participants } = rep;

  const sheets: Sheet[] = [{
    name: '追蹤總覽',
    header: ['手機（遮罩）', '姓名', '身分', '佛光人', '督導區', '分會', 'LINE 綁定狀況', '綁定代碼', '綁定碼建立時間',
      ...STAGES.map((s) => `${stageCode(s)} 填寫時間`)],
    rows: participants.map((p) => [p.phone, p.name, p.role ? ROLE_LABEL[p.role] : '', p.is_fgs ? '是' : '否', p.supervisor_area, p.fgs_branch,
      BIND_LABEL[p.bind.state], p.bind.code ?? '', p.bind.created_at ? fmtDateTime(p.bind.created_at) : '',
      ...STAGES.map((s) => (p.responses[s] ? fmtDateTime(p.responses[s]!.submitted_at) : ''))]),
  }];
  for (const s of STAGES) {
    const list = participants.filter((p) => p.responses[s]);
    const qs = [...new Map([...questionsFor(schema, s, 'general'), ...questionsFor(schema, s, 'cadre')].map((q) => [q.id, q])).values()];
    sheets.push({
      name: `${stageCode(s)} ${STAGE_META[s].short}`.slice(0, 30),
      header: ['手機（遮罩）', '身分', '填寫時間', 'LINE 綁定狀況', ...schema.dimensions.map((d) => `${d.label}（平均）`), ...qs.map((q) => q.label)],
      rows: list.map((p) => {
        const r = p.responses[s]!;
        const byId = new Map(r.answers.map((a) => [a.id, a.value]));
        return [p.phone, ROLE_LABEL[r.role], fmtDateTime(r.submitted_at), BIND_LABEL[p.bind.state],
          ...schema.dimensions.map((d) => (typeof r.dims[d.key] === 'number' ? Number(r.dims[d.key].toFixed(2)) : '')),
          ...qs.map((q) => byId.get(q.id) ?? '')];
      }),
    });
  }
  await audit('admin', 'event.report', event.id, format);
  const filename = `SIA-${event.id}-報表-${taipeiDate()}.${format}`;
  const disp = `attachment; filename="${encodeURIComponent(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
  if (format === 'xlsx') {
    const buf = await toXlsx(sheets);
    return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': disp } });
  }
  return new Response(toCsv(sheets), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': disp } });
}
