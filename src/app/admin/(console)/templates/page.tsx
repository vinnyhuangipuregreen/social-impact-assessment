import { listTemplates } from '@/services/templates';
import { listQuestionSets } from '@/services/question-sets';
import { PageHeader } from '@/components/ui';
import { TemplateList } from './TemplateList';
import { QuestionSetLibrary } from './QuestionSetLibrary';
import { EVENT_TYPE_LIST } from '@/lib/event-types';
import { STAGES } from '@/lib/types';

export const metadata = { title: '問卷模板庫' };
export const dynamic = 'force-dynamic';

export default async function TemplatesPage() {
  const [sets, tpls] = await Promise.all([listQuestionSets(), listTemplates()]);
  const usage = new Map(tpls.map((t) => [t.id, t.usage]));
  const legacy = tpls.filter((t) => !t.event_type);
  return (
    <>
      <PageHeader title="問卷模板庫"
        desc="3 種活動類型 × 4 個問卷週期 × 2 種身分角色，共 24 份模板。分會建立活動時，系統依活動類型自動套用並凍結問卷，之後修改模板不影響已建立的活動。" />
      <QuestionSetLibrary sets={sets.map((s) => ({
        id: s.id, event_type: s.event_type, stage: s.stage, role: s.role, count: s.questions.length,
        scale: s.questions.filter((q) => q.type === 'scale').length, required: s.questions.filter((q) => q.required).length,
        updated_at: s.updated_at, updated_by: s.updated_by,
        usage: usage.get(EVENT_TYPE_LIST.find((t) => t.key === s.event_type)?.templateId ?? '') ?? 0,
      }))} />
      {legacy.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-[17px] font-bold text-ink-soft">舊版問卷模板（{legacy.length}）— 僅供既有活動使用，新活動不再套用</summary>
          <div className="mt-4">
            <TemplateList items={legacy.map((t) => ({
              id: t.id, name: t.name, year: t.year, description: t.description, active: t.active, usage: t.usage, updated_at: t.updated_at,
              counts: STAGES.map((s) => t.schema.stages[s].common.length + t.schema.stages[s].general.length + t.schema.stages[s].cadre.length),
            }))} />
          </div>
        </details>
      )}
    </>
  );
}
