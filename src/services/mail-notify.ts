import { sendMail, mailConfigured, mailSender } from '@/adapters/mail';
import { getSettings, audit } from './settings';
import { one } from '@/adapters/db';

export const DEFAULT_MAIL_TEST_TO = 'vinnyhuang.ipuregreen@gmail.com';

export interface MailOutcome { sent: boolean; to: string; test: boolean; error?: string }

function siteUrl(): string {
  const u = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'https://social-impact-assessment.vercel.app';
  return u.replace(/\/$/, '');
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const twTime = (d = new Date()) => new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);

/** 收件者：測試模式一律寄到測試信箱，正式模式寄到分會信箱 */
/** 寄送設定：分會與督導區各自一組（督導區的設定鍵加上 region_ 前綴） */
export type MailAudience = 'branch' | 'region';
export async function mailSettingsFor(audience: MailAudience): Promise<{ test: boolean; testTo: string; fromName: string }> {
  const s = await getSettings();
  const p = audience === 'region' ? 'region_' : '';
  return { test: (s[`${p}mail_test_mode`] ?? 'true') !== 'false', testTo: s[`${p}mail_test_to`] || DEFAULT_MAIL_TEST_TO, fromName: s[`${p}mail_from_name`] || 'SIA 社會影響力評估' };
}

async function resolveRecipient(branchEmail: string, audience: MailAudience = 'branch'): Promise<{ to: string; test: boolean; fromName: string }> {
  const c = await mailSettingsFor(audience);
  return { to: c.test ? c.testTo : branchEmail, test: c.test, fromName: c.fromName };
}


interface PinMailInput {
  audience: 'branch' | 'region'; targetId: string; code: string; name: string; email: string; pin: string; kind: '核發' | '重設';
}

/** 核發碼通知信（分會、督導區共用版型；核發碼只出現在內文，不放主旨、不寫入紀錄） */
async function sendPinMail(m: PinMailInput): Promise<MailOutcome> {
  const isRegion = m.audience === 'region';
  const who = isRegion ? '督導區' : '分會';
  const codeLabel = isRegion ? '督導區代號' : '分會代碼';
  const { to, test, fromName } = await resolveRecipient(m.email, m.audience);
  if (!to) return { sent: false, to: '', test, error: `此${who}沒有${who}信箱` };
  if (!mailConfigured()) return { sent: false, to, test, error: '尚未設定寄信帳號' };

  // 督導區登入功能尚未開放：信中不放登入按鈕，只提醒妥善保管
  const login = isRegion ? '' : `${siteUrl()}/branch`;
  const when = twTime();
  const subject = `${test ? '【測試】' : ''}SIA ${who}登入核發碼通知｜${m.code} ${m.name}`;
  const notes = [
    `本核發碼由總會於 ${when} ${m.kind}${m.kind === '重設' ? '，舊的核發碼已立即失效' : ''}。`,
    ...(isRegion ? ['督導區登入功能開放後，即可使用督導區代號與此核發碼登入。'] : []),
    '請妥善保管，勿轉寄或公開；如需更換，請聯繫總會重設。',
    '如果您沒有申請這組核發碼，請忽略本信並通知總會。',
  ];
  const intro = isRegion ? '您的 SIA 督導區登入核發碼如下：' : '您的 SIA 分會籌備專區登入核發碼如下：';
  const testLine = `【測試信件】正式上線後，本信將寄給${who}信箱：${m.email || '（未設定）'}`;
  const text = [
    ...(test ? [testLine, ''] : []),
    `${m.code} ${m.name} 您好：`, '', intro, '',
    `　${codeLabel}：${m.code}`, `　登入核發碼：${m.pin}`, '', ...(login ? [`登入網址：${login}`, ''] : []),
    ...notes.map((n) => `・${n}`), '', '佛光 SIA 社會影響力評估平台', '（本信由系統自動寄出，請勿直接回覆）',
  ].join('\n');
  const html = `<!doctype html><html lang="zh-Hant"><body style="margin:0;background:#F8FAF8;font-family:'Microsoft JhengHei','PingFang TC','Noto Sans TC',sans-serif;color:#1E2923">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAF8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #DDE5DD">
${test ? `<tr><td style="background:#FFF6DD;color:#6B5314;font-size:14px;font-weight:bold;padding:10px 24px">${esc(testLine)}</td></tr>` : ''}
<tr><td style="background:#0B5D27;padding:20px 24px"><div style="color:#C9A23F;font-size:13px;font-weight:bold;letter-spacing:2px">SIA 社會影響力評估</div>
<div style="color:#fff;font-size:20px;font-weight:bold;margin-top:4px">${who}登入核發碼通知</div></td></tr>
<tr><td style="padding:24px;font-size:16px;line-height:1.7">
<p style="margin:0 0 12px">${esc(m.code)} ${esc(m.name)} 您好：</p>
<p style="margin:0 0 16px">${intro}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="background:#F1F7EC;border-radius:12px;width:100%"><tr><td style="padding:16px 20px">
<div style="font-size:14px;color:#55625A">${codeLabel}</div><div style="font-size:20px;font-weight:bold;font-family:Consolas,monospace">${esc(m.code)}</div>
<div style="font-size:14px;color:#55625A;margin-top:10px">登入核發碼</div><div style="font-size:30px;font-weight:bold;letter-spacing:6px;color:#0B5D27;font-family:Consolas,monospace">${esc(m.pin)}</div>
</td></tr></table>
${login ? `<p style="margin:20px 0"><a href="${esc(login)}" style="display:inline-block;background:#65B307;color:#fff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:10px">前往分會籌備專區登入</a></p>` : '<div style="height:16px"></div>'}
<ul style="margin:0;padding-left:20px;font-size:14px;color:#55625A">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
</td></tr>
<tr><td style="border-top:1px solid #E6ECE6;padding:14px 24px;font-size:13px;color:#7A867E">佛光 SIA 社會影響力評估平台・本信由系統自動寄出，請勿直接回覆</td></tr>
</table></td></tr></table></body></html>`;

  const r = await sendMail({ to, subject, text, html, fromName });
  const action = isRegion ? 'mail.region_pin' : 'mail.branch_pin';
  await audit('system', r.ok ? action : `${action}_failed`, m.targetId,
    `${m.kind}核發碼通知 ${m.code} → ${to}${test ? '（測試）' : ''}${r.ok ? '' : `：${r.error}`}`);
  return r.ok ? { sent: true, to, test } : { sent: false, to, test, error: r.error };
}

/** 核發／重設分會登入核發碼後寄出通知信 */
export async function sendBranchPinMail(branchId: string, pin: string, kind: '核發' | '重設'): Promise<MailOutcome> {
  const b = await one<{ code: string; name: string; email: string }>('SELECT code, name, email FROM sia_branches WHERE id = ?', [branchId]);
  if (!b) return { sent: false, to: '', test: true, error: '找不到分會' };
  return sendPinMail({ audience: 'branch', targetId: branchId, code: b.code, name: b.name, email: b.email, pin, kind });
}

/** 核發／重設督導區登入核發碼後寄出通知信 */
export async function sendRegionPinMail(regionId: string, pin: string, kind: '核發' | '重設'): Promise<MailOutcome> {
  const r = await one<{ code: string; name: string; email: string }>('SELECT code, name, email FROM sia_regions WHERE id = ?', [regionId]);
  if (!r) return { sent: false, to: '', test: true, error: '找不到督導區' };
  return sendPinMail({ audience: 'region', targetId: regionId, code: r.code, name: r.name, email: r.email, pin, kind });
}

/** 後台「寄送測試信」（分會或督導區那一組設定的測試收件者） */
export async function sendTestMail(audience: MailAudience = 'branch'): Promise<MailOutcome> {
  const c = await mailSettingsFor(audience);
  const target = c.testTo, fromName = c.fromName;
  if (!mailConfigured()) return { sent: false, to: target, test: true, error: '尚未設定寄信帳號（MAIL_USER／MAIL_APP_PASSWORD）' };
  const when = twTime();
  const r = await sendMail({
    to: target, fromName, subject: `【測試】SIA 寄信設定測試（${audience === 'region' ? '督導區登入核發碼' : '分會登入核發碼'}）`,
    text: `這是 SIA 社會影響力評估平台的寄信測試（${when}）。\n寄件帳號：${mailSender()}\n收到本信代表寄信設定正確。`,
    html: `<p style="font-family:sans-serif;font-size:16px">這是 SIA 社會影響力評估平台的寄信測試（${esc(when)}）。<br>寄件帳號：${esc(mailSender())}<br>收到本信代表寄信設定正確。</p>`,
  });
  await audit('admin', r.ok ? 'mail.test' : 'mail.test_failed', target, r.ok ? '寄信測試成功' : r.error);
  return r.ok ? { sent: true, to: target, test: true } : { sent: false, to: target, test: true, error: r.error };
}
