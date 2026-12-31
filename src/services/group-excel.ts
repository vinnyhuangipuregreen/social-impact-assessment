import { clean } from './branch-import';
import { one } from '@/adapters/db';
import { taipeiDate } from '@/lib/util';
import { getRegionEventInfo, regionBranches } from './group-reg';
import { titleNames } from './group-titles';
import { DEFAULT_ROWS, GROUP_SHUTTLE, MAX_MEMBERS, NO_SHIRT, emptyMember, isBlankMember, type GroupMember } from '@/lib/group';

/** 範例檔名：區協會_督導區代號_督導區名稱_團報名單_YYYYMMDD.xlsx（沒有督導區時為 團報名單_YYYYMMDD.xlsx） */
export async function groupTemplateName(regionId?: string): Promise<string> {
  const day = taipeiDate().replace(/-/g, '');
  if (!regionId) return `團報名單_${day}.xlsx`;
  const r = await one<{ area: string; code: string; name: string }>('SELECT area, code, name FROM sia_regions WHERE id = ?', [regionId]);
  const safe = (v?: string) => String(v ?? '').trim().replace(/[\\/:*?"<>|\s]+/g, '');
  const parts = [safe(r?.area), safe(r?.code), safe(r?.name)].filter(Boolean);
  return `${[...parts, '團報名單', day].join('_')}.xlsx`;
}

/** 欄位同「團報名單.xlsx」 */
export const GROUP_COLUMNS = ['序號', '分會代號', '分會名稱', '姓名', '年齡', '手機號碼', '佛光會職稱', '活動服尺寸', '是否需要接駁'] as const;
const ROWS = 300;

/**
 * 團報名單範例檔：欄位與下拉選單同「團報名單.xlsx」；活動服尺寸依該活動設定，
 * 有督導區時另附「分會清單」工作表，分會代號可下拉、分會名稱自動帶出。
 */
export async function buildGroupTemplate(eventId: string, regionId?: string): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const info = await getRegionEventInfo(eventId);
  const branches = regionId ? await regionBranches(regionId) : [];
  const titles = await titleNames();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('團報名單', { views: [{ state: 'frozen', ySplit: 1 }] });
  // 不需要活動服的活動，範例檔不放「活動服尺寸」欄
  const cols = GROUP_COLUMNS.filter((h) => info.need_shirt || h !== '活動服尺寸');
  const col = (h: string) => String.fromCharCode(65 + cols.indexOf(h as (typeof cols)[number]));
  ws.columns = cols.map((h) => ({ header: h, width: h === '分會名稱' ? 22 : h === '活動服尺寸' ? 22 : h === '佛光會職稱' ? 14 : h === '手機號碼' ? 14 : 10 }));
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B5D27' } };
  const list = (items: readonly string[]) => [`"${items.join(',')}"`];
  if (branches.length) {
    const ref = wb.addWorksheet('分會清單');
    ref.columns = [{ header: '分會代號', width: 10 }, { header: '分會名稱', width: 24 }];
    branches.forEach((b) => ref.addRow([b.code, b.name]));
  }
  // 佛光會職稱依後台「參數設定」，放在「職稱清單」工作表（選項多也不受 Excel 255 字元限制）
  const tws = wb.addWorksheet('職稱清單');
  tws.columns = [{ header: '佛光會職稱', width: 16 }];
  titles.forEach((t) => tws.addRow([t]));
  for (let r = 2; r <= ROWS + 1; r++) {
    const row = ws.getRow(r);
    if (r - 1 <= DEFAULT_ROWS) row.getCell(1).value = r - 1;
    if (branches.length) {
      ws.getCell(`B${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`分會清單!$A$2:$A$${branches.length + 1}`] };
      ws.getCell(`C${r}`).value = { formula: `IF(B${r}="","",IFERROR(VLOOKUP(B${r},分會清單!$A:$B,2,FALSE),""))` };
    }
    ws.getCell(`${col('佛光會職稱')}${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: [`職稱清單!$A$2:$A$${titles.length + 1}`] };
    if (info.need_shirt) ws.getCell(`${col('活動服尺寸')}${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: list([...info.sizes, NO_SHIRT]) };
    ws.getCell(`${col('是否需要接駁')}${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: list(GROUP_SHUTTLE) };
    ws.getCell(`F${r}`).numFmt = '@';
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export class GroupImportError extends Error { constructor(message: string, public details: string[] = []) { super(message); } }

/** 讀取上傳的團報名單（只帶入畫面，不直接寫入；送出時再檢查） */
export async function parseGroupXlsx(buf: ArrayBuffer, regionId: string): Promise<{ members: GroupMember[]; warnings: string[] }> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch { throw new GroupImportError('無法讀取檔案，請上傳 Excel（.xlsx）格式的團報名單'); }
  const ws = wb.getWorksheet('團報名單') ?? wb.worksheets[0];
  if (!ws) throw new GroupImportError('檔案裡沒有工作表');
  const head = new Map<string, number>();
  ws.getRow(1).eachCell((c, i) => { const t = clean(c.value); if ((GROUP_COLUMNS as readonly string[]).includes(t)) head.set(t, i); });
  const need = ['姓名', '手機號碼'].filter((c) => !head.has(c));
  if (need.length || (!head.has('分會代號') && !head.has('分會名稱'))) {
    throw new GroupImportError('欄位與「團報名單」範例檔不符', [`第一列需要：${GROUP_COLUMNS.join('、')}`]);
  }
  const branches = await regionBranches(regionId);
  const byCode = new Map(branches.map((b) => [b.code.toUpperCase(), b])), byName = new Map(branches.map((b) => [b.name, b]));
  const members: GroupMember[] = [];
  const warnings: string[] = [];
  ws.eachRow((r, n) => {
    if (n === 1) return;
    const g = (c: string) => (head.has(c) ? clean(r.getCell(head.get(c)!).value) : '');
    const m = emptyMember();
    m.branch_code = g('分會代號').toUpperCase().replace(/\s/g, '');
    m.branch_name = g('分會名稱');
    m.name = g('姓名'); m.phone = g('手機號碼').replace(/[\s-]/g, ''); m.title = g('佛光會職稱'); m.shirt_size = g('活動服尺寸'); m.shuttle = g('是否需要接駁');
    const age = g('年齡'); m.age = age ? Number(age) : null;
    if (m.phone && /^9\d{8}$/.test(m.phone)) m.phone = `0${m.phone}`; // Excel 把開頭的 0 吃掉
    if (isBlankMember({ ...m, branch_name: '' })) return;
    const b = (m.branch_code && byCode.get(m.branch_code)) || (m.branch_name && byName.get(m.branch_name)) || null;
    if (b) { m.branch_id = b.id; m.branch_code = b.code; m.branch_name = b.name; }
    else if (m.branch_code || m.branch_name) warnings.push(`第 ${n} 列：分會「${m.branch_code || m.branch_name}」不在本督導區，請重新選擇`);
    members.push(m);
  });
  if (!members.length) throw new GroupImportError('檔案裡沒有團報名單資料');
  if (members.length > MAX_MEMBERS) throw new GroupImportError(`團報名單最多 ${MAX_MEMBERS} 位，這個檔案有 ${members.length} 位`);
  return { members, warnings };
}
