import { z } from 'zod';
import { ok, fail, handleError } from '@/lib/api';
import { templateMetaZ, templateSchemaZ } from '@/lib/validation';
import { deleteTemplate, duplicateTemplate, getTemplate, setTemplateActive, updateTemplate } from '@/services/templates';
import { audit } from '@/services/settings';
import type { TemplateSchema } from '@/lib/types';

export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

export async function GET(_req: Request, { params }: Ctx) {
  const t = await getTemplate(params.id);
  return t ? ok(t) : fail(404, 'NOT_FOUND', '找不到模板');
}

export async function PUT(req: Request, { params }: Ctx) {
  try {
    const body = await req.json();
    const meta = templateMetaZ.parse(body);
    const schema = templateSchemaZ.parse(body.schema) as TemplateSchema;
    await updateTemplate(params.id, { ...meta, description: meta.description ?? '' }, schema);
    await audit('admin', 'template.update', params.id, meta.name);
    return ok({ id: params.id });
  } catch (e) { return handleError(e); }
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { action, active } = z.object({ action: z.enum(['duplicate', 'toggle']), active: z.boolean().optional() }).parse(await req.json());
    if (action === 'duplicate') {
      const id = await duplicateTemplate(params.id);
      await audit('admin', 'template.duplicate', params.id, String(id));
      return id ? ok({ id }) : fail(404, 'NOT_FOUND', '找不到模板');
    }
    await setTemplateActive(params.id, !!active);
    await audit('admin', active ? 'template.enable' : 'template.disable', params.id);
    return ok({ id: params.id });
  } catch (e) { return handleError(e); }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const r = await deleteTemplate(params.id);
  if (r === 'in_use') return fail(409, 'IN_USE', '此模板已有活動使用，無法刪除，請改為停用');
  await audit('admin', 'template.delete', params.id);
  return ok({ id: params.id });
}
