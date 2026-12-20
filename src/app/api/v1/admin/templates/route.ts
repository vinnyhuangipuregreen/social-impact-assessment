import { ok, handleError } from '@/lib/api';
import { templateMetaZ } from '@/lib/validation';
import { createTemplate, listTemplates } from '@/services/templates';
import { audit } from '@/services/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  return ok(await listTemplates());
}

export async function POST(req: Request) {
  try {
    const meta = templateMetaZ.parse(await req.json());
    const id = await createTemplate({ ...meta, description: meta.description ?? '' });
    await audit('admin', 'template.create', id, meta.name);
    return ok({ id }, { status: 201 });
  } catch (e) { return handleError(e); }
}
