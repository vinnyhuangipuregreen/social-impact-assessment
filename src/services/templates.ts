import { all, one, run } from '@/adapters/db';
import { ensureDb } from './bootstrap';
import type { Template, TemplateSchema } from '@/lib/types';
import { safeJson, shortId } from '@/lib/util';
import { DEFAULT_TEMPLATE_SCHEMA } from '@/lib/default-template';

interface TplRow { id: string; name: string; year: number; description: string; active: number; schema_json: string; created_at: string; updated_at: string; event_type?: string | null }

const toTpl = (r: TplRow): Template => ({
  id: r.id, name: r.name, year: Number(r.year), description: r.description, active: Number(r.active) === 1,
  schema: safeJson<TemplateSchema>(r.schema_json, DEFAULT_TEMPLATE_SCHEMA), created_at: r.created_at, updated_at: r.updated_at,
  event_type: r.event_type ?? null,
});

export async function listTemplates(onlyActive = false): Promise<(Template & { usage: number })[]> {
  await ensureDb();
  const rows = await all<TplRow & { usage: number }>(
    `SELECT t.*, (SELECT COUNT(*) FROM sia_events e WHERE e.template_id = t.id) AS usage
     FROM sia_templates t ${onlyActive ? 'WHERE t.active = 1' : ''} ORDER BY t.active DESC, t.year DESC, t.updated_at DESC`);
  return rows.map((r) => ({ ...toTpl(r), usage: Number(r.usage) }));
}

export async function getTemplate(id: string): Promise<Template | null> {
  await ensureDb();
  const r = await one<TplRow>('SELECT * FROM sia_templates WHERE id = ?', [id]);
  return r ? toTpl(r) : null;
}

export async function createTemplate(meta: { name: string; year: number; description: string; active: boolean }, schema?: TemplateSchema): Promise<string> {
  await ensureDb();
  const id = shortId('TPL', 6);
  await run('INSERT INTO sia_templates (id, name, year, description, active, schema_json) VALUES (?,?,?,?,?,?)',
    [id, meta.name, meta.year, meta.description, meta.active ? 1 : 0, JSON.stringify(schema ?? DEFAULT_TEMPLATE_SCHEMA)]);
  return id;
}

export async function updateTemplate(id: string, meta: { name: string; year: number; description: string; active: boolean }, schema: TemplateSchema): Promise<void> {
  await run(`UPDATE sia_templates SET name=?, year=?, description=?, active=?, schema_json=?, updated_at=datetime('now') WHERE id=?`,
    [meta.name, meta.year, meta.description, meta.active ? 1 : 0, JSON.stringify(schema), id]);
}

export async function duplicateTemplate(id: string): Promise<string | null> {
  const t = await getTemplate(id);
  if (!t) return null;
  return createTemplate({ name: `${t.name}（複製）`, year: t.year, description: t.description, active: false }, t.schema);
}

export async function setTemplateActive(id: string, active: boolean): Promise<void> {
  await run(`UPDATE sia_templates SET active=?, updated_at=datetime('now') WHERE id=?`, [active ? 1 : 0, id]);
}

export async function deleteTemplate(id: string): Promise<'ok' | 'in_use'> {
  const u = await one<{ c: number }>('SELECT COUNT(*) AS c FROM sia_events WHERE template_id = ?', [id]);
  if (Number(u?.c ?? 0) > 0) return 'in_use';
  await run('DELETE FROM sia_templates WHERE id = ?', [id]);
  return 'ok';
}
