import { z } from 'zod';
import { ok, fail, handleError } from '@/lib/api';
import { parseImage } from '@/lib/group-api';
import { GroupError } from '@/services/group-reg';
import { SizeError, saveTypeSizes } from '@/services/type-sizes';

export const dynamic = 'force-dynamic';

const bodyZ = z.object({
  sizes: z.array(z.string().max(40)).max(30),
  /** 參考圖：data URL（JPG／PNG／WebP，2 MB 以內）；'remove' 表示刪除 */
  size_image: z.string().max(3_000_000).optional(),
});

/** 儲存某活動類型的活動服尺寸與參考圖 */
export async function PUT(req: Request, { params }: { params: { key: string } }) {
  try {
    const b = bodyZ.parse(await req.json());
    return ok(await saveTypeSizes(params.key, b.sizes, parseImage(b.size_image)));
  } catch (e) {
    if (e instanceof SizeError) return fail(e.status, e.status === 404 ? 'NOT_FOUND' : 'VALIDATION', e.message, e.fields);
    if (e instanceof GroupError) return fail(e.status, 'VALIDATION', e.message, e.fields);
    return handleError(e);
  }
}
