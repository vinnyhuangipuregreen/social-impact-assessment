import { NextResponse } from 'next/server';
import { LINE_GUIDE_DEFAULT, getLineGuideImage } from '@/services/settings';

export const dynamic = 'force-dynamic';

/** 問卷完成頁的「官方 LINE 設定」圖片：後台有上傳就用上傳的，否則轉到預設圖 */
export async function GET(req: Request) {
  const img = await getLineGuideImage();
  if (!img) return NextResponse.redirect(new URL(LINE_GUIDE_DEFAULT, req.url), { status: 307, headers: { 'Cache-Control': 'public, max-age=300' } });
  return new Response(new Uint8Array(img.data), { headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=300' } });
}
