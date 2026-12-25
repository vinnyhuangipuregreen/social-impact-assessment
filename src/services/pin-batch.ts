import { all, batch, one, run } from '@/adapters/db';
import { shortId } from '@/lib/util';
import { ensureDb } from './bootstrap';
import { audit, getSettings } from './settings';
import { resetBranchPin } from './branches';
import { resetRegionPin } from './region-accounts';
import { DEFAULT_MAIL_TEST_TO, sendBranchPinMail, sendRegionPinMail } from './mail-notify';

/** 批次種類：分會帳號或督導區帳號 */
export type PinBatchKind = 'branch' | 'region';

/** 每次處理的筆數（每封信約 1 秒，避免超過伺服器單次執行時間） */
export const SEND_CHUNK = 8;
export const MAX_BATCH = 300;

export class BatchError extends Error { constructor(message: string, public status = 400) { super(message); } }

export interface PinBatch {
  id: string; created_at: string; actor: string; total: number; sent: number; failed: number;
  test_mode: number; recipient: string; reset_enabled: number; finished_at: string | null; pending: number; kind: PinBatchKind;
}
export interface PinBatchItem {
  id: string; batch_id: string; branch_id: string; area: string; region_name: string; temple: string;
  code: string; name: string; email: string; kind: string; status: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped'; sent_to: string; error: string; sent_at: string | null;
}

/**
 * 建立批次：選取的分會中，停用的略過；已開通的分會預設略過（resetEnabled=true 才重設，舊驗證碼會失效）。
 * 只建立明細，實際核發與寄信由 sendBatchChunk 分段處理。
 */
export async function createPinBatch(branchIds: string[], opts: { resetEnabled: boolean; actor?: string; kind?: PinBatchKind }) {
  const kind: PinBatchKind = opts.kind ?? 'branch';
  await ensureDb();
  const ids = [...new Set(branchIds)].slice(0, MAX_BATCH + 1);
  const who = kind === 'region' ? '督導區' : '分會';
  if (ids.length === 0) throw new BatchError(`請先勾選要發送的${who}`);
  if (ids.length > MAX_BATCH) throw new BatchError(`一次最多 ${MAX_BATCH} 個${who}，請分批發送`);
  const ph = ids.map(() => '?').join(',');
  const rows = kind === 'region'
    ? await all<{ id: string; code: string; name: string; area: string; region_name: string; temple: string; email: string; active: number; has_pin: number }>(
      `SELECT r.id, r.code, r.name, r.area, r.name AS region_name, '' AS temple, r.email, r.active, CASE WHEN r.pin_hash <> '' THEN 1 ELSE 0 END AS has_pin
       FROM sia_regions r WHERE r.id IN (${ph}) ORDER BY r.code`, ids)
    : await all<{ id: string; code: string; name: string; area: string; region_name: string; temple: string; email: string; active: number; has_pin: number }>(
      `SELECT b.id, b.code, b.name, b.area, r.name AS region_name, b.temple, b.email, b.active, CASE WHEN b.pin_hash <> '' THEN 1 ELSE 0 END AS has_pin
       FROM sia_branches b JOIN sia_regions r ON r.id = b.region_id WHERE b.id IN (${ph}) ORDER BY b.code`, ids);
  const s = await getSettings();
  const test = (s.mail_test_mode ?? 'true') !== 'false';
  const recipient = test ? (s.mail_test_to || DEFAULT_MAIL_TEST_TO) : '各分會信箱';
  const batchId = shortId('PB', 10);
  const stmts: { sql: string; args: (string | number)[] }[] = [];
  let total = 0; const skipped: string[] = [];
  for (const b of rows) {
    if (!Number(b.active)) { skipped.push(`${b.code} 已停用`); continue; }
    if (Number(b.has_pin) && !opts.resetEnabled) { skipped.push(`${b.code} 已開通`); continue; }
    if (!test && !b.email) { skipped.push(`${b.code} 沒有${who}信箱`); continue; }
    total++;
    stmts.push({ sql: `INSERT INTO sia_pin_batch_items (id, batch_id, branch_id, area, region_name, temple, code, name, email, kind) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      args: [shortId('PI', 12), batchId, b.id, b.area ?? '', b.region_name ?? '', b.temple ?? '', b.code, b.name, b.email ?? '', Number(b.has_pin) ? '重設' : '核發'] });
  }
  if (total === 0) throw new BatchError(`沒有可發送的${who}（${skipped.slice(0, 5).join('、')}${skipped.length > 5 ? '…' : ''}）`);
  stmts.unshift({ sql: `INSERT INTO sia_pin_batches (id, actor, total, test_mode, recipient, reset_enabled, kind) VALUES (?,?,?,?,?,?,?)`,
    args: [batchId, opts.actor ?? 'admin', total, test ? 1 : 0, test ? recipient : `各${who}信箱`, opts.resetEnabled ? 1 : 0, kind] });
  await batch(stmts);
  await audit(opts.actor ?? 'admin', 'pin_batch.create', batchId, `批次發送${who}核發碼：${total} 個${who}${skipped.length ? `，略過 ${skipped.length}` : ''}${test ? '（測試）' : ''}`);
  return { batchId, total, skipped };
}

/** 處理批次中尚未發送的下一段：核發／重設驗證碼並寄出通知信 */
export async function sendBatchChunk(batchId: string) {
  await ensureDb();
  const b = await one<{ id: string; finished_at: string | null; kind: PinBatchKind }>('SELECT id, finished_at, kind FROM sia_pin_batches WHERE id = ?', [batchId]);
  if (!b) throw new BatchError('找不到這個批次', 404);
  const isRegion = b.kind === 'region';
  const items = await all<PinBatchItem>(`SELECT * FROM sia_pin_batch_items WHERE batch_id = ? AND status = 'pending' ORDER BY code LIMIT ${SEND_CHUNK}`, [batchId]);
  for (const it of items) {
    // 先把這筆標成處理中，避免同一批次被重複送出時重複核發
    const claimed = await run(`UPDATE sia_pin_batch_items SET status = 'sending' WHERE id = ? AND status = 'pending'`, [it.id]);
    if (!claimed) continue;
    const cur = await one<{ active: number }>(`SELECT active FROM ${isRegion ? 'sia_regions' : 'sia_branches'} WHERE id = ?`, [it.branch_id]);
    if (!cur || !Number(cur.active)) {
      await run(`UPDATE sia_pin_batch_items SET status = 'skipped', error = ?, sent_at = datetime('now') WHERE id = ?`, [isRegion ? '督導區已停用' : '分會已停用', it.id]);
      continue;
    }
    const pin = isRegion ? await resetRegionPin(it.branch_id) : await resetBranchPin(it.branch_id);
    await audit('admin', isRegion ? 'region.reset_pin' : 'branch.reset_pin', it.branch_id, `批次 ${batchId}`);
    const m = isRegion
      ? await sendRegionPinMail(it.branch_id, pin, it.kind === '重設' ? '重設' : '核發')
      : await sendBranchPinMail(it.branch_id, pin, it.kind === '重設' ? '重設' : '核發');
    await run(`UPDATE sia_pin_batch_items SET status = ?, sent_to = ?, error = ?, sent_at = datetime('now') WHERE id = ?`,
      [m.sent ? 'sent' : 'failed', m.to, m.sent ? '' : (m.error ?? '寄信失敗'), it.id]);
  }
  return refreshBatch(batchId);
}

async function refreshBatch(batchId: string) {
  const c = await one<{ sent: number; failed: number; pending: number }>(
    `SELECT SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent,
            SUM(CASE WHEN status IN ('failed','skipped') THEN 1 ELSE 0 END) AS failed,
            SUM(CASE WHEN status IN ('pending','sending') THEN 1 ELSE 0 END) AS pending
     FROM sia_pin_batch_items WHERE batch_id = ?`, [batchId]);
  const sent = Number(c?.sent ?? 0), failed = Number(c?.failed ?? 0), pending = Number(c?.pending ?? 0);
  await run(`UPDATE sia_pin_batches SET sent = ?, failed = ?, finished_at = CASE WHEN ? = 0 THEN COALESCE(finished_at, datetime('now')) ELSE NULL END WHERE id = ?`,
    [sent, failed, pending, batchId]);
  return { batchId, sent, failed, pending };
}

export async function listPinBatches(kind: PinBatchKind = 'branch'): Promise<PinBatch[]> {
  await ensureDb();
  const rows = await all<PinBatch>(`SELECT b.*, (SELECT COUNT(*) FROM sia_pin_batch_items i WHERE i.batch_id = b.id AND i.status IN ('pending','sending')) AS pending
    FROM sia_pin_batches b WHERE COALESCE(b.kind, 'branch') = ? ORDER BY b.created_at DESC LIMIT 500`, [kind]);
  return rows.map((r) => ({ ...r, total: Number(r.total), sent: Number(r.sent), failed: Number(r.failed), pending: Number(r.pending) }));
}

export async function getPinBatch(batchId: string): Promise<{ batch: PinBatch; items: PinBatchItem[] } | null> {
  await ensureDb();
  const list = await all<PinBatch>(`SELECT b.*, (SELECT COUNT(*) FROM sia_pin_batch_items i WHERE i.batch_id = b.id AND i.status IN ('pending','sending')) AS pending
    FROM sia_pin_batches b WHERE b.id = ?`, [batchId]);
  if (!list[0]) return null;
  const items = await all<PinBatchItem>('SELECT * FROM sia_pin_batch_items WHERE batch_id = ? ORDER BY code', [batchId]);
  return { batch: list[0], items };
}
