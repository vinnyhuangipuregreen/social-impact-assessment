import { getSizeImage } from '@/services/group-reg';

export const dynamic = 'force-dynamic';

/** 活動服尺寸參考圖 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const img = await getSizeImage(params.id);
  if (!img) return new Response('Not found', { status: 404 });
  return new Response(img.data, { headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=300' } });
}
