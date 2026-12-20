import QRCode from 'qrcode';
import { requestOrigin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** 產生站內網址的 QR Code（僅允許站內路徑，避免被濫用為任意 QR 產生器） */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const path = url.searchParams.get('path') ?? '/';
  if (!/^\/survey\/[A-Z0-9-]+\/T[0-3]$/.test(path)) return new Response('invalid path', { status: 400 });
  const target = `${requestOrigin()}${path}`;
  const format = url.searchParams.get('format') === 'png' ? 'png' : 'svg';
  const opts = { margin: 2, color: { dark: '#0B5D27', light: '#FFFFFF' }, errorCorrectionLevel: 'M' as const };
  if (format === 'png') {
    const buf = await QRCode.toBuffer(target, { ...opts, width: 1024 });
    return new Response(new Uint8Array(buf), {
      headers: { 'Content-Type': 'image/png', 'Content-Disposition': `attachment; filename="sia-qr-${path.split('/').slice(2).join('-')}.png"`, 'Cache-Control': 'public, max-age=86400' },
    });
  }
  const svg = await QRCode.toString(target, { ...opts, type: 'svg' });
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' } });
}
