import { z } from 'zod';
import QRCode from 'qrcode';
import { ok, handleError } from '@/lib/api';
import { startLineBinding } from '@/services/survey';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { token } = z.object({ token: z.string().min(10) }).parse(await req.json());
    const r = await startLineBinding(token);
    if (r.mode !== 'line') return ok(r);
    // 電腦版 LINE 不會自動帶入訊息：提供 QR Code 讓使用者用手機掃描（手機會自動帶入綁定碼）
    const qr = await QRCode.toString(r.url, { type: 'svg', margin: 1, color: { dark: '#06C755', light: '#FFFFFF' }, errorCorrectionLevel: 'M' });
    return ok({ ...r, message: `綁定 ${r.code}`, qr });
  } catch (e) { return handleError(e); }
}
