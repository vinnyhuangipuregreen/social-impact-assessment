/**
 * SIA 資料庫建置／替換腳本
 *   npm run db:setup     建立 sia_ 資料表（不存在才建立），空資料庫自動寫入示範資料
 *   npm run db:reset     刪除並重建所有 sia_ 資料表 + 示範資料
 *   npm run db:replace   【替換舊系統】先備份資料庫中所有資料表到 backup/，
 *                        刪除「所有非 sia_ 開頭的舊資料表」與 sia_ 資料表，再重建 + 示範資料
 * 連線：TURSO_DATABASE_URL / TURSO_AUTH_TOKEN；未設定則使用本機 data/sia-local.db
 */
import fs from 'node:fs';
import path from 'node:path';
import { getDb, dbMode } from '../src/adapters/db';
import { createSchema, dropSiaTables, seed, tableCounts } from '../src/services/bootstrap';
import { upgradeToV8, upgradeToV10, upgradeToV12, upgradeToV13, upgradeToV14, upgradeToV15, upgradeToV16, upgradeToV17, upgradeToV18, upgradeToV19, upgradeToV20, upgradeToV21, upgradeToV22, upgradeToV23, upgradeToV24, upgradeToV25, upgradeToV26, upgradeToV27 } from '../src/services/migrations';

const mode = process.argv.includes('--replace') ? 'replace' : process.argv.includes('--reset') ? 'reset' : 'setup';

async function main() {
  const db = getDb();
  console.log(`▶ 資料庫：${dbMode() === 'turso' ? process.env.TURSO_DATABASE_URL : '本機 SQLite'}　模式：${mode}`);
  const tables = (await db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_litestream%' AND name NOT LIKE 'libsql_%'")).rows.map((r) => String(r.name));

  if (mode === 'replace') {
    const dir = path.join(process.cwd(), 'backup', `db-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    fs.mkdirSync(dir, { recursive: true });
    for (const t of tables) {
      const rs = await db.execute(`SELECT * FROM "${t}"`);
      const ddl = (await db.execute({ sql: "SELECT sql FROM sqlite_master WHERE name = ?", args: [t] })).rows[0]?.sql;
      fs.writeFileSync(path.join(dir, `${t}.json`), JSON.stringify({ ddl, rows: rs.rows.map((r) => ({ ...r })) }, (_k, v) => (typeof v === 'bigint' ? Number(v) : v), 2));
      console.log(`  備份 ${t}（${rs.rows.length} 筆）`);
    }
    console.log(`✔ 舊資料已備份至 ${dir}`);
    await db.execute('PRAGMA foreign_keys = OFF');
    const old = tables.filter((t) => !t.startsWith('sia_'));
    const views = (await db.execute("SELECT name FROM sqlite_master WHERE type='view'")).rows.map((r) => String(r.name));
    for (const v of views) await db.execute(`DROP VIEW IF EXISTS "${v}"`);
    // 舊資料表之間可能有外鍵關聯：失敗的先略過，多輪重試直到全部刪除
    let pending = [...old];
    for (let pass = 1; pending.length && pass <= 5; pass++) {
      const failed: string[] = [];
      for (const t of pending) {
        try { await db.execute(`DROP TABLE IF EXISTS "${t}"`); console.log(`  刪除舊資料表 ${t}`); }
        catch { failed.push(t); }
      }
      pending = failed;
    }
    if (pending.length) throw new Error(`以下舊資料表無法刪除：${pending.join(', ')}（資料已備份，可手動處理）`);
    await dropSiaTables();
  } else if (mode === 'reset') {
    await dropSiaTables();
  }

  await createSchema();
  const c = await db.execute('SELECT COUNT(*) AS c FROM sia_regions');
  if (Number(c.rows[0].c) === 0) {
    const r = await seed();
    await upgradeToV8(); // 示範活動改用 YYYYMMDD-0001 代碼
    await upgradeToV10(); // 24 份問卷模板
    await upgradeToV12(); // 移除舊版問卷模板
    await upgradeToV13(); // 分會總表_20261224 主檔
    await upgradeToV14(); // 停用日期
    await upgradeToV15(); // 核發日期
    await upgradeToV16(); // 批次發送核發碼歷程
    await upgradeToV17(); // 恢復提早發送的推播
    await upgradeToV18(); // 督導區帳號
    await upgradeToV19(); // 督導區活動與團報
    await upgradeToV20(); // 團體管理
    await upgradeToV21(); // 平台更名
    await upgradeToV22(); // 佛光會職稱設定
    await upgradeToV23(); // 活動類型設定
    await upgradeToV24(); // 活動服尺寸設定
    await upgradeToV25(); // 功德金設定
    await upgradeToV26(); // 問卷模板預設版本
    await upgradeToV27(); // 問卷參數設定（SROI）
    console.log(`✔ 已寫入示範資料：${r.participants} 位參加者、${r.responses} 份問卷`);
  } else {
    console.log('• 已有資料，略過示範資料寫入');
  }
  console.table(await tableCounts());
}

main().then(() => process.exit(0)).catch((e) => { console.error('✖ 失敗：', e); process.exit(1); });
