import { createClient, type Client, type InValue } from '@libsql/client';
import path from 'node:path';
import fs from 'node:fs';

/**
 * 資料庫 Adapter（libSQL）
 * - 設定 TURSO_DATABASE_URL → 連線 Turso 雲端
 * - 未設定 → 自動使用本機 SQLite 檔（Mock-First，零阻塞）
 * 未來切換 PostgreSQL 時，只需替換本檔與 schema.ts 的 DDL，services 層無需更動。
 */
let client: Client | null = null;

export function dbMode(): 'turso' | 'local' {
  return process.env.TURSO_DATABASE_URL ? 'turso' : 'local';
}

export function getDb(): Client {
  if (client) return client;
  const url = process.env.TURSO_DATABASE_URL;
  if (url) {
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  } else {
    // Vercel 等唯讀環境退回 /tmp
    const dir = process.env.VERCEL ? '/tmp' : path.join(process.cwd(), 'data');
    fs.mkdirSync(dir, { recursive: true });
    client = createClient({ url: `file:${path.join(dir, 'sia-local.db')}` });
  }
  return client;
}

export type Row = Record<string, unknown>;

export async function all<T = Row>(sql: string, args: InValue[] = []): Promise<T[]> {
  const rs = await getDb().execute({ sql, args });
  return rs.rows.map((r) => ({ ...r }) as unknown as T);
}

export async function one<T = Row>(sql: string, args: InValue[] = []): Promise<T | null> {
  const rows = await all<T>(sql, args);
  return rows[0] ?? null;
}

export async function run(sql: string, args: InValue[] = []): Promise<number> {
  const rs = await getDb().execute({ sql, args });
  return rs.rowsAffected;
}

export async function batch(stmts: { sql: string; args?: InValue[] }[]): Promise<void> {
  if (!stmts.length) return;
  const CHUNK = 200;
  for (let i = 0; i < stmts.length; i += CHUNK) {
    await getDb().batch(stmts.slice(i, i + CHUNK).map((s) => ({ sql: s.sql, args: s.args ?? [] })), 'write');
  }
}
