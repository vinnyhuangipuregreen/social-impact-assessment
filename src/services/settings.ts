import { all, run, one } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import { DEFAULT_SROI_PARAMS } from '@/lib/default-template';
import type { SroiParams } from '@/lib/types';
import { safeJson } from '@/lib/util';

export type Settings = Record<string, string>;
export const SECRET_KEYS = ['line_channel_access_token', 'line_channel_secret'];

export async function getSettings(): Promise<Settings> {
  await ensureDb();
  const rows = await all<{ key: string; value: string }>('SELECT key, value FROM sia_settings');
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  // 環境變數優先（不落地資料庫的安全做法）
  if (process.env.LINE_CHANNEL_ACCESS_TOKEN) s.line_channel_access_token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (process.env.LINE_CHANNEL_SECRET) s.line_channel_secret = process.env.LINE_CHANNEL_SECRET;
  return s;
}

export function maskSecret(v: string): string {
  if (!v) return '';
  return v.length <= 8 ? '••••' : `${v.slice(0, 4)}••••••${v.slice(-4)}`;
}

export async function publicSettings(): Promise<Settings> {
  const s = await getSettings();
  for (const k of SECRET_KEYS) s[k] = maskSecret(s[k] ?? '');
  return s;
}

export async function updateSettings(patch: Settings): Promise<void> {
  await ensureDb();
  for (const [k, v] of Object.entries(patch)) {
    if (SECRET_KEYS.includes(k) && v.includes('••')) continue; // 遮罩值不覆寫
    await run(`INSERT INTO sia_settings (key, value, updated_at) VALUES (?,?,datetime('now'))
               ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, [k, v]);
  }
}

export async function getSroiParams(): Promise<SroiParams> {
  await ensureDb();
  const r = await one<{ value_json: string }>("SELECT value_json FROM sia_parameters WHERE key = 'sroi'");
  return { ...DEFAULT_SROI_PARAMS, ...safeJson<Partial<SroiParams>>(r?.value_json, {}) };
}

export async function saveSroiParams(p: SroiParams): Promise<void> {
  await ensureDb();
  await run(`INSERT INTO sia_parameters (key, value_json, updated_at) VALUES ('sroi', ?, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`, [JSON.stringify(p)]);
}

export async function audit(actor: string, action: string, target = '', detail = ''): Promise<void> {
  try {
    await run('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)', [actor, action, target, detail.slice(0, 1000)]);
  } catch { /* 稽核失敗不影響主流程 */ }
}

export async function recentAudit(limit = 30) {
  await ensureDb();
  return all<{ id: number; actor: string; action: string; target: string; detail: string; created_at: string }>(
    'SELECT * FROM sia_audit_logs ORDER BY id DESC LIMIT ?', [limit]);
}
