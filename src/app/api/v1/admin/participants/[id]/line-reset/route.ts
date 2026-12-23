import { ok, handleError } from '@/lib/api';
import { resetLineBinding } from '@/services/survey';

export const dynamic = 'force-dynamic';

/** 後台重設參加者的 LINE 綁定 */
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    return ok(await resetLineBinding(params.id, 'admin'));
  } catch (e) { return handleError(e); }
}
