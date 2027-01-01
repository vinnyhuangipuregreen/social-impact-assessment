import { notFound } from 'next/navigation';
import { getQuestionSet } from '@/services/question-sets';
import { CYCLE_LABEL, ROLE_OPTIONS } from '@/lib/event-types';
import { typeByKeyDb } from '@/services/event-type-store';
import { SetEditor } from './SetEditor';

export const metadata = { title: '編輯問卷模板' };
export const dynamic = 'force-dynamic';

export default async function EditSet({ params }: { params: { id: string } }) {
  const s = await getQuestionSet(params.id);
  if (!s) notFound();
  const type = (await typeByKeyDb(s.event_type))?.label ?? s.event_type;
  const role = ROLE_OPTIONS.find((r) => r.role === s.role)?.label ?? s.role;
  return (
    <SetEditor id={s.id} title={`${s.stage} ${CYCLE_LABEL[s.stage]}・${role}`} chips={[type, CYCLE_LABEL[s.stage], role]}
      description={s.description} initial={s.questions} updatedAt={s.updated_at} prefix={s.stage.toLowerCase()} />
  );
}
