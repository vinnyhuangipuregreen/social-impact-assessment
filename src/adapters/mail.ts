import nodemailer from 'nodemailer';

/**
 * 寄信 Adapter（Gmail SMTP）。帳號與應用程式密碼只放在環境變數
 * MAIL_USER、MAIL_APP_PASSWORD（由 deploy\sia-mail.env 同步到 Vercel），不寫進資料庫或程式碼。
 */
export interface MailInput { to: string; subject: string; text: string; html: string; fromName?: string; replyTo?: string }
export type MailResult = { ok: true; id: string } | { ok: false; error: string };

export function mailConfigured(): boolean {
  return !!process.env.MAIL_USER && !!process.env.MAIL_APP_PASSWORD;
}
export function mailSender(): string { return process.env.MAIL_USER ?? ''; }

let transport: nodemailer.Transporter | null = null;
function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.MAIL_HOST || 'smtp.gmail.com',
      port: Number(process.env.MAIL_PORT || 465),
      secure: Number(process.env.MAIL_PORT || 465) === 465,
      auth: { user: process.env.MAIL_USER, pass: (process.env.MAIL_APP_PASSWORD ?? '').replace(/\s/g, '') },
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
    });
  }
  return transport;
}

export async function sendMail(m: MailInput): Promise<MailResult> {
  if (!mailConfigured()) return { ok: false, error: '尚未設定寄信帳號（MAIL_USER／MAIL_APP_PASSWORD）' };
  try {
    const from = `"${(m.fromName || 'SIA 社會影響力評估').replace(/"/g, '')}" <${mailSender()}>`;
    const info = await getTransport().sendMail({ from, to: m.to, subject: m.subject, text: m.text, html: m.html, replyTo: m.replyTo });
    return { ok: true, id: String(info.messageId ?? '') };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/Invalid login|Username and Password not accepted|535/i.test(msg)) return { ok: false, error: 'Gmail 拒絕登入：請確認應用程式密碼是否正確或已失效' };
    if (/timeout|ETIMEDOUT|ECONNECTION/i.test(msg)) return { ok: false, error: '連線寄信主機逾時，請稍後再試' };
    return { ok: false, error: `寄信失敗：${msg.slice(0, 160)}` };
  }
}
