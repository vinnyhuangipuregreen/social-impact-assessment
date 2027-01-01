import { all } from '@/adapters/db';
import { getDashboard, type DashScope } from './analytics';
import { PHASE_LABEL, ROLE_LABEL, STAGE_META, type Role, type Stage } from '@/lib/types';
import { fmtDate, safeJson } from '@/lib/util';
import { DIMENSIONS } from '@/lib/default-template';

export type Sheet = { name: string; header: string[]; rows: (string | number)[][] };

export async function buildReport(kind: 'summary' | 'events' | 'sroi' | 'responses' | 'all', branchId?: string, scope?: DashScope): Promise<Sheet[]> {
  const d = await getDashboard({ branchId, scope });
  const sheets: Sheet[] = [];
  if (kind === 'summary' || kind === 'all') {
    sheets.push({
      name: '總覽', header: ['指標', '數值'], rows: [
        ['累計場次', d.kpi.events], ['有效參加人次（T0）', d.kpi.participants], ['問卷總份數', d.kpi.responses],
        ['平均回收率', `${(d.kpi.avgRate * 100).toFixed(1)}%`], ['第 1 年 SROI 倍數', d.kpi.sroi.toFixed(2)],
        ['預估社會價值（NT$）', Math.round(d.kpi.totalValue)], ['總投入（NT$）', Math.round(d.kpi.totalInvestment)],
        ...d.funnel.map((f) => [`${STAGE_META[f.stage].label} 回收率`, `${(f.rate * 100).toFixed(1)}%（${f.count}/${f.eligible}）`] as (string | number)[]),
      ],
    });
  }
  if (kind === 'events' || kind === 'all') {
    sheets.push({
      name: '活動明細',
      header: ['活動代碼', '活動名稱', '類型', '督導區', '分會代碼', '分會名稱', '縣市', '地區', '活動日期', '狀態', '預估人數', 'T0', 'T1', 'T2', 'T3', '投入（NT$）', '社會價值（NT$）', 'SROI'],
      rows: d.events.map((e) => [e.id, e.name, e.type, e.region_name ?? '', e.branch_code ?? '', e.branch_name ?? '', e.city ?? '', e.district ?? '', fmtDate(e.event_date), PHASE_LABEL[e.phase],
        e.expected_count, e.counts.T0, e.counts.T1, e.counts.T2, e.counts.T3, e.budget, Math.round(e.value), Number(e.sroi.toFixed(2))]),
    });
  }
  if (kind === 'sroi' || kind === 'all') {
    sheets.push({
      name: 'SROI 成果指標',
      header: ['成果指標', '有效配對人次', '進步人次', '平均變化', '第 1 年社會價值（NT$）'],
      rows: d.sroi.dims.map((x) => [x.label, x.measured, x.improved, Number(x.avgDelta.toFixed(2)), Math.round(x.net)]),
    });
  }
  if (kind === 'responses' || kind === 'all') {
    const ids = d.events.map((e) => e.id);
    const rows = ids.length ? await all<{ event_id: string; event_name: string; phone_masked: string; stage: Stage; role: Role; dim_scores_json: string; submitted_at: string; is_fgs: number }>(
      `SELECT r.event_id, e.name AS event_name, p.phone_masked, r.stage, r.role, r.dim_scores_json, r.submitted_at, p.is_fgs
       FROM sia_responses r JOIN sia_events e ON e.id = r.event_id JOIN sia_participants p ON p.id = r.participant_id
       WHERE r.event_id IN (${ids.map(() => '?').join(',')}) ORDER BY r.event_id, r.stage, r.submitted_at`, ids) : [];
    const dims = DIMENSIONS;
    sheets.push({
      name: '填答紀錄（已遮罩）',
      header: ['活動代碼', '活動名稱', '手機（遮罩）', '階段', '身分', '佛光人', ...dims.map((x) => x.label), '填寫時間'],
      rows: rows.map((r) => {
        const s = safeJson<Record<string, number>>(r.dim_scores_json, {});
        return [r.event_id, r.event_name, r.phone_masked, r.stage, ROLE_LABEL[r.role], Number(r.is_fgs) ? '是' : '否', ...dims.map((x) => s[x.key] ?? ''), r.submitted_at];
      }),
    });
  }
  return sheets;
}

export function toCsv(sheets: Sheet[]): string {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + sheets.map((s) => [`# ${s.name}`, s.header.map(esc).join(','), ...s.rows.map((r) => r.map(esc).join(','))].join('\r\n')).join('\r\n\r\n');
}

export async function toXlsx(sheets: Sheet[]): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = '永續影響力評估平台';
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    ws.addRow(s.header);
    s.rows.forEach((r) => ws.addRow(r));
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B5D27' } };
    ws.columns.forEach((c, i) => { c.width = Math.min(40, Math.max(10, ...[s.header[i], ...s.rows.map((r) => r[i])].map((v) => String(v ?? '').length * 1.8))); });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
