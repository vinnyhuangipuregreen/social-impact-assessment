import { notFound } from 'next/navigation';
import { getTemplate } from '@/services/templates';
import { TemplateEditor } from './TemplateEditor';

export const metadata = { title: '編輯問卷模板' };

export default async function EditTemplate({ params }: { params: { id: string } }) {
  const t = await getTemplate(params.id);
  if (!t) notFound();
  return <TemplateEditor initial={t} />;
}
