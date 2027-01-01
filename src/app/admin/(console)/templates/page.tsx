import { listTemplates } from '@/services/templates';
import { listQuestionSets } from '@/services/question-sets';
import { PageHeader } from '@/components/ui';
import { QuestionSetLibrary } from './QuestionSetLibrary';
import { typeRows } from '@/services/event-type-store';

export const metadata = { title: '問卷模板管理' };
export const dynamic = 'force-dynamic';

export default async function TemplatesPage({ searchParams }: { searchParams: { type?: string } }) {
  const [sets, tpls, types] = await Promise.all([listQuestionSets(), listTemplates(), typeRows()]);
  const usage = new Map(tpls.map((t) => [t.id, t.usage]));
  return (
    <>
      <PageHeader title="問卷模板管理"
        desc={`${types.length} 種活動類型 × 4 個問卷週期 × 2 種身分角色，共 ${types.length * 8} 份模板。分會建立活動時，系統依活動類型自動套用並凍結問卷，之後修改模板不影響已建立的活動。活動類型可在「參數設定」→「活動類型」維護。`} />
      <QuestionSetLibrary initialType={types.some((t) => t.key === searchParams.type) ? searchParams.type : ''} types={types.map((t) => ({ key: t.key, label: t.label }))} sets={sets.map((s) => ({
        id: s.id, event_type: s.event_type, stage: s.stage, role: s.role, count: s.questions.length,
        scale: s.questions.filter((q) => q.type === 'scale').length, required: s.questions.filter((q) => q.required).length,
        updated_at: s.updated_at, updated_by: s.updated_by,
        usage: usage.get(types.find((t) => t.key === s.event_type)?.template_id ?? '') ?? 0,
      }))} />
    </>
  );
}
