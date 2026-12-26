import { z } from 'zod';
import { ok, fail, handleError } from '@/lib/api';
import { lineGuideInfo, saveLineGuideImage } from '@/services/settings';

export const dynamic = 'force-dynamic';

const bodyZ = z.object({ image: z.string().min(1) });

/** 上傳「官方 LINE 設定」圖片（JPG／PNG／WebP，3 MB 以內） */
export async function PUT(req: Request) {
  try {
    const { image } = bodyZ.parse(await req.json());
    const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
    if (!m) return fail(422, 'INVALID_IMAGE', '圖片只接受 JPG、PNG 或 WebP');
    if (m[2].length * 0.75 > 3 * 1024 * 1024) return fail(422, 'IMAGE_TOO_LARGE', '圖片需在 3 MB 以內');
    await saveLineGuideImage({ data: m[2], type: m[1] });
    return ok(await lineGuideInfo());
  } catch (e) { return handleError(e); }
}

/** 恢復預設圖片 */
export async function DELETE() {
  try { await saveLineGuideImage(null); return ok(await lineGuideInfo()); } catch (e) { return handleError(e); }
}
