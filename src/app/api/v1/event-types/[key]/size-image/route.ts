import { getTypeSizeImage } from '@/services/type-sizes';

export const dynamic = 'force-dynamic';

/** 活動類型的活動服尺寸參考圖 */
export async function GET(_req: Request, { params }: { params: { key: string } }) {
  const img = await getTypeSizeImage(params.key);
  if (!img) return new Response('Not found', { status: 404 });
  return new Response(img.data, { headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=300' } });
}
