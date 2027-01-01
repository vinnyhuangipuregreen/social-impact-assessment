import { DEFAULT_LIFECYCLE } from '@/lib/lifecycle';
import { all, batch, one, getDb } from '@/adapters/db';
import { DDL, TABLES, SCHEMA_VERSION } from '@/lib/schema';
import { ORG_ROWS, orgRegions } from '@/lib/org';
import { upgradeSchema, upgradeToV8, upgradeToV10, upgradeToV12, upgradeToV13, upgradeToV14, upgradeToV15, upgradeToV16, upgradeToV17, upgradeToV18, upgradeToV19, upgradeToV20, upgradeToV21, upgradeToV22, upgradeToV23, upgradeToV24, upgradeToV25, upgradeToV26, upgradeToV27 } from './migrations';
import { DEFAULT_TEMPLATE_SCHEMA, DEFAULT_SROI_PARAMS, DIMENSIONS } from '@/lib/default-template';
import { hashPhone, hashPin } from '@/lib/security';
import { computeDimScores, questionsFor } from '@/lib/scoring';
import { addDays, maskPhone, taipeiDate, taipeiMorningIso } from '@/lib/util';
import type { Answers, Role, Stage } from '@/lib/types';
import type { InValue } from '@libsql/client';

let ready: Promise<void> | null = null;

/** 確保資料表存在；若為空資料庫則自動寫入 Seed Data（Zero-Blocker） */
export function ensureDb(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await createSchema();
      const has = await one<{ c: number }>('SELECT COUNT(*) AS c FROM sia_regions');
      if (!has || Number(has.c) === 0) { await seed(); await upgradeToV8(); await upgradeToV10(); await upgradeToV12(); await upgradeToV13(); await upgradeToV14(); await upgradeToV15(); await upgradeToV16(); await upgradeToV17(); await upgradeToV18(); await upgradeToV19(); await upgradeToV20(); await upgradeToV21(); await upgradeToV22(); await upgradeToV23(); await upgradeToV24(); await upgradeToV25(); await upgradeToV26(); await upgradeToV27(); } // 新代碼格式＋24 份模板
      else await upgradeSchema(); // 非破壞性升級：只新增欄位與資料，不刪除任何既有紀錄
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

export async function createSchema(): Promise<void> {
  await batch(DDL.map((sql) => ({ sql })));
}

export async function dropSiaTables(): Promise<void> {
  const reversed = [...TABLES].reverse();
  await getDb().execute('PRAGMA foreign_keys = OFF');
  await batch(reversed.map((t) => ({ sql: `DROP TABLE IF EXISTS ${t}` })));
}

// ───────── Seed Data ─────────
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 示範用：已開通登入的分會（其餘分會需由總會於後台核發驗證碼） */
export const DEMO_BRANCHES = [
  { code: 'A101', contact: '林美惠', pin: '260001' },
  { code: 'A108', contact: '陳志明', pin: '260002' },
  { code: 'F111', contact: '王秀英', pin: '260003' },
  { code: 'G111', contact: '張文雄', pin: '260004' },
  { code: 'O101', contact: '黃淑芬', pin: '260005' },
  { code: 'O110', contact: '吳建宏', pin: '260006' },
].map((d) => {
  const o = ORG_ROWS.find((r) => r.code === d.code)!;
  return { ...d, id: `BR-${d.code}`, name: o.name, region: o.region };
});

const SURNAMES = '陳林黃張李王吳劉蔡楊許鄭謝洪郭邱曾廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾彭游詹胡施沈余盧梁趙顏柯翁魏孫戴'.split('');
const GIVEN = ['淑芬', '美玲', '志明', '俊傑', '雅婷', '怡君', '家豪', '建宏', '秀英', '文雄', '麗華', '冠宇', '佩珊', '宗翰', '惠如', '明德', '玉蘭', '承恩', '詩涵', '宏仁', '春美', '金生', '育誠', '彥廷', '靜宜', '國華', '素貞', '柏翰', '欣怡', '正雄'];

export async function seed(): Promise<{ participants: number; responses: number }> {
  const r = rng(20261220);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const clamp = (v: number) => Math.max(1, Math.min(5, Math.round(v)));
  const today = taipeiDate();
  const stmts: { sql: string; args?: InValue[] }[] = [];
  const add = (sql: string, args: InValue[]) => stmts.push({ sql, args });

  // 督導區 & 分會（正式組織主檔：organization.csv）
  const regions = orgRegions();
  const regionId = new Map(regions.map((r) => [r.name, `RG-${r.code}`]));
  for (const r of regions) add('INSERT INTO sia_regions (id, code, name) VALUES (?,?,?)', [`RG-${r.code}`, r.code, r.name]);
  const demoByCode = new Map(DEMO_BRANCHES.map((d, i) => [d.code, { ...d, i }]));
  for (const o of ORG_ROWS) {
    const d = demoByCode.get(o.code);
    const phone = d ? `09${String(12000000 + d.i * 1371337).slice(0, 8)}` : '';
    add(`INSERT INTO sia_branches (id, code, name, region_id, contact_name, contact_phone_masked, contact_phone_hash, pin_hash,
           verify_status, discrepancy, alt_name, basis, source_url, ref_urls, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [`BR-${o.code}`, o.code, o.name, regionId.get(o.region)!, d?.contact ?? '', phone ? maskPhone(phone) : '', phone ? hashPhone(phone) : '',
        d ? hashPin(d.pin) : '', o.status || '原有資料', o.discrepancy, o.altName, o.basis, o.source, JSON.stringify(o.refs), addDays(today, -400)]);
    if (d) add('INSERT INTO sia_branch_contacts (id, branch_id, contact_name, contact_phone_masked, started_at) VALUES (?,?,?,?,?)',
      [`BC-${o.code}`, `BR-${o.code}`, d.contact, maskPhone(phone), addDays(today, -400)]);
  }

  // 問卷模板
  const tplId = 'TPL-2026-STD';
  const tplJson = JSON.stringify(DEFAULT_TEMPLATE_SCHEMA);
  add('INSERT INTO sia_templates (id, name, year, description, active, schema_json) VALUES (?,?,?,?,?,?)',
    [tplId, '2026 標準公益版', 2026, 'T0~T3 完整題組，含一般參加者／幹部差異題；五大影響力向度。', 1, tplJson]);
  add('INSERT INTO sia_templates (id, name, year, description, active, schema_json) VALUES (?,?,?,?,?,?)',
    ['TPL-2025-STD', '2025 標準版（封存）', 2025, '前一年度版本，僅供歷史活動對照。', 0, tplJson]);

  // 活動（日期以今天為基準動態生成，讓各階段狀態永遠正確）
  const events = [
    { id: 'EV-PREP01', branch: 'BR-O110', name: '無塑生活工作坊', type: '環保講座', offset: 21, expected: 40, budget: 30000, loc: '花蓮市文化局演講廳', geo: ['花蓮縣', '花蓮市'], desc: '帶領社區民眾認識一次性塑膠的環境衝擊，現場示範自備餐具與減塑購物技巧。', counts: [14, 0, 0, 0] },
    { id: 'EV-LIVE01', branch: 'BR-F111', name: '長者共餐關懷日', type: '社區關懷', offset: 0, expected: 35, budget: 45000, loc: '台中市北屯區活動中心', geo: ['臺中市', '北屯區'], desc: '邀請獨居與高齡長者共餐，並由志工進行健康關懷與生活陪伴。', counts: [28, 19, 0, 0] },
    { id: 'EV-3MON01', branch: 'BR-A101', name: '綠色家園公益路跑', type: '公益路跑', offset: -100, expected: 60, budget: 120000, loc: '台北市士林區社子島河濱公園', geo: ['臺北市', '士林區'], desc: '5K 親子公益路跑，沿途設置環保補給站，報名費全數投入社區綠化。', counts: [52, 45, 30, 0] },
    { id: 'EV-DONE01', branch: 'BR-O101', name: '七星潭淨灘行動', type: '淨灘淨山', offset: -230, expected: 45, budget: 60000, loc: '花蓮縣七星潭海岸', geo: ['花蓮縣', '新城鄉'], desc: '分組清理海岸垃圾並進行分類紀錄，結束後分享海洋廢棄物調查成果。', counts: [38, 34, 27, 22] },
    { id: 'EV-DONE02', branch: 'BR-A108', name: '低碳飲食講座', type: '環保講座', offset: -270, expected: 35, budget: 28000, loc: '台北市信義區活動中心', geo: ['臺北市', '信義區'], desc: '介紹蔬食與在地當季飲食的減碳效益，並提供簡易料理示範。', counts: [30, 27, 20, 16] },
    { id: 'EV-DONE03', branch: 'BR-G111', name: '樂齡健康學習營', type: '樂齡學習', offset: -330, expected: 30, budget: 52000, loc: '彰化縣鹿港鎮老人會館', geo: ['彰化縣', '鹿港鎮'], desc: '連續四週的樂齡課程，涵蓋健康操、防詐騙與數位生活應用。', counts: [26, 24, 18, 15] },
  ];
  for (const e of events) {
    const date = addDays(today, e.offset);
    add(`INSERT INTO sia_events (id, branch_id, name, type, event_date, expected_count, budget, location, city, district, description, template_id, template_snapshot, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [e.id, e.branch, e.name, e.type, date, e.expected, e.budget, e.loc, e.geo[0], e.geo[1], e.desc, tplId, tplJson, `${addDays(date, -35)} 10:00:00`]);
  }

  // 參加者池
  const POOL = 170;
  const people = Array.from({ length: POOL }, (_, i) => {
    const phone = `09${String(10000000 + Math.floor(r() * 89999999)).padStart(8, '0')}`;
    const isFgs = r() < 0.3;
    const fb = pick(ORG_ROWS);
    return {
      id: `P-${String(i + 1).padStart(4, '0')}`, phone, name: pick(SURNAMES) + pick(GIVEN), isFgs,
      area: isFgs ? fb.region : '', fgsBranch: isFgs ? `${fb.code} ${fb.name}` : '',
      role: (r() < 0.12 ? 'cadre' : 'general') as Role,
      base: Object.fromEntries(DIMENSIONS.map((d) => [d.key, 2.3 + r() * 1.4])) as Record<string, number>,
      line: r() < 0.55 ? `U${Math.floor(r() * 1e16).toString(16).padStart(14, '0')}` : null,
    };
  });
  const usedPeople = new Set<string>();
  const boost: Record<string, Partial<Record<string, number>>> = {
    '環保講座': { environment: 0.6 }, '淨灘淨山': { environment: 0.7, health: 0.2 }, '公益路跑': { health: 0.6, social: 0.2 },
    '社區關懷': { social: 0.6, civic: 0.3 }, '樂齡學習': { wellbeing: 0.5, social: 0.4 },
  };
  const stageGain: Record<Stage, number> = { T0: 0, T1: 0.9, T2: 0.7, T3: 0.6 };
  const stageDayOffset: Record<Stage, number> = { T0: -10, T1: 0, T2: 92, T3: 183 };
  let responses = 0;

  for (const e of events) {
    const date = addDays(today, e.offset);
    const shuffled = [...people].sort(() => r() - 0.5).slice(0, e.counts[0]);
    shuffled.forEach((p, idx) => {
      usedPeople.add(p.id);
      for (const [si, stage] of (['T0', 'T1', 'T2', 'T3'] as Stage[]).entries()) {
        const n = e.counts[si];
        const answered = idx < n;
        if (answered) {
          const ans: Answers = {};
          for (const q of questionsFor(DEFAULT_TEMPLATE_SCHEMA, stage, p.role)) {
            if (q.type === 'scale') {
              const base = q.dimension ? p.base[q.dimension] : 3.6;
              const b = q.dimension ? boost[e.type]?.[q.dimension] ?? 0 : 0;
              ans[q.id] = clamp(base + (stage === 'T0' ? 0 : stageGain[stage] + b) + (r() - 0.5) * 1.2);
            } else if (q.type === 'single') ans[q.id] = pick(q.options ?? ['']);
            else if (q.type === 'multi') ans[q.id] = (q.options ?? []).filter(() => r() < 0.4);
            else if (q.type === 'number') ans[q.id] = Math.round((q.min ?? 0) + r() * Math.min(20, (q.max ?? 10) - (q.min ?? 0)));
            else if (q.type === 'text' && r() < 0.3) ans[q.id] = pick(['謝謝志工們的用心！', '希望可以多辦幾場', '收穫很多，下次會帶家人來', '流程很順暢', '場地有點小，但氣氛很好']);
          }
          const dims = computeDimScores(DEFAULT_TEMPLATE_SCHEMA, stage, p.role, ans);
          let sub = addDays(date, stageDayOffset[stage] + (stage === 'T0' ? -Math.floor(r() * 20) : stage === 'T1' ? 0 : Math.floor(r() * 8)));
          if (sub > today) sub = today;
          add(`INSERT INTO sia_responses (id, event_id, participant_id, stage, role, answers_json, dim_scores_json, submitted_at)
               VALUES (?,?,?,?,?,?,?,?)`,
            [`RS-${e.id}-${p.id}-${stage}`, e.id, p.id, stage, p.role, JSON.stringify(ans), JSON.stringify(dims), `${sub} ${String(9 + Math.floor(r() * 9)).padStart(2, '0')}:${String(Math.floor(r() * 60)).padStart(2, '0')}:00`]);
          responses++;
        }
        if (stage === 'T0') continue;
        const schedDate = addDays(date, DEFAULT_LIFECYCLE.stages[stage].open ?? 0);
        const schedIso = taipeiMorningIso(schedDate);
        const due = schedDate <= today;
        const status = answered ? 'sent' : due ? (stage === 'T1' || e.id === 'EV-3MON01' ? 'pending' : 'sent') : 'pending';
        add(`INSERT INTO sia_notifications (id, event_id, participant_id, stage, channel, status, scheduled_at, sent_at, payload)
             VALUES (?,?,?,?,?,?,?,?,?)`,
          [`NT-${e.id}-${p.id}-${stage}`, e.id, p.id, stage, p.line ? 'line' : 'sms', status, schedIso, status === 'sent' ? schedIso : null,
            JSON.stringify({ title: `${e.name}｜${stage} 問卷已開放` })]);
      }
    });
  }
  for (const p of people.filter((x) => usedPeople.has(x.id))) {
    add(`INSERT INTO sia_participants (id, phone_hash, phone_masked, name, is_fgs, supervisor_area, fgs_branch, line_user_id, created_at)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      [p.id, hashPhone(p.phone), maskPhone(p.phone), p.name, p.isFgs ? 1 : 0, p.area, p.fgsBranch, p.line, `${addDays(today, -360)} 09:00:00`]);
  }

  // 參數與設定
  add('INSERT INTO sia_parameters (key, value_json) VALUES (?,?)', ['sroi', JSON.stringify(DEFAULT_SROI_PARAMS)]);
  const settings: Record<string, string> = {
    schema_version: String(SCHEMA_VERSION), notify_driver: process.env.NOTIFY_DRIVER || 'mock', demo_hints: 'true',
    time_lock_mode: 'strict', webhook_url: '', line_channel_access_token: '', line_channel_secret: '',
    line_api_endpoint: 'https://api.line.me/v2/bot/message/push', line_webhook_url: '', cors_whitelist: '',
    org_name: '綠色公益基金會',
  };
  for (const [k, v] of Object.entries(settings)) add('INSERT INTO sia_settings (key, value) VALUES (?,?)', [k, v]);
  add('INSERT INTO sia_audit_logs (actor, action, target, detail) VALUES (?,?,?,?)', ['system', 'seed', 'database', '初始化示範資料']);

  // 參加者需先於回應寫入（外鍵）：重新排序
  const ordered = [
    ...stmts.filter((s) => !/sia_responses|sia_notifications/.test(s.sql)),
    ...stmts.filter((s) => /sia_responses|sia_notifications/.test(s.sql)),
  ];
  await batch(ordered);
  return { participants: usedPeople.size, responses };
}

export async function tableCounts(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of TABLES) {
    const r = await all<{ c: number }>(`SELECT COUNT(*) AS c FROM ${t}`);
    out[t] = Number(r[0]?.c ?? 0);
  }
  return out;
}
