import { stageCode } from '@/lib/types';
import { notFound } from 'next/navigation';
import { getQuestionSet } from '@/services/question-sets';
import { CYCLE_LABEL, ROLE_OPTIONS, typeByKey } from '@/lib/event-types';
import { SetEditor } from './SetEditor';

export const metadata = { title: '編輯問卷模板' };
export const dynamic = 'force-dynamic';

export default async function EditSet({ params }: { params: { id: string } }) {
  const s = await getQuestionSet(params.id);
  if (!s) notFound();
  const type = typeByKey(s.event_type)?.label ?? s.event_type;
  const role = ROLE_OPTIONS.find((r) => r.role === s.role)?.label ?? s.role;
  return (
    <SetEditor id={s.id} title={`${stageCode(s.stage)} ${CYCLE_LABEL[s.stage]}・${role}`} chips={[type, CYCLE_LABEL[s.stage], role]}
      description={s.description} initial={s.questions} prefix={s.stage.toLowerCase()} />
  );
}
