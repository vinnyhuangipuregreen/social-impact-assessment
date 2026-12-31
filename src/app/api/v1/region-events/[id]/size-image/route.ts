import { one } from '@/adapters/db';
import { typeByLabelDb } from '@/services/event-type-store';
import { getTypeSizeImage } from '@/services/type-sizes';

export const dynamic = 'force-dynamic';

/** 活動服尺寸參考圖（依活動的活動類型，取「參數設定」→「活動服尺寸」的圖片） */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const ev = await one<{ type: string }>('SELECT type FROM sia_events WHERE id = ?', [params.id]);
  const t = ev ? await typeByLabelDb(ev.type) : null;
  const img = t ? await getTypeSizeImage(t.key) : null;
  if (!img) return new Response('Not found', { status: 404 });
  return new Response(img.data, { headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=300' } });
}
