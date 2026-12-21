import { notFound, redirect } from 'next/navigation';
import { getSurveyForm } from '@/services/survey';
import { publicDirectory } from '@/services/organization';
import { STAGES, type Stage } from '@/lib/types';
import { SurveyWizard } from './SurveyWizard';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { eventId: string; stage: string } }) {
  return { title: `${params.stage} 問卷`, robots: { index: false } };
}

export default async function SurveyPage({ params }: { params: { eventId: string; stage: string } }) {
  if (!STAGES.includes(params.stage as Stage)) notFound();
  const form = await getSurveyForm(params.eventId, params.stage as Stage);
  if (form && form.event.id !== params.eventId) redirect(`/survey/${form.event.id}/${params.stage}`); // 舊代碼 → 新代碼
  if (!form) notFound();
  const directory = await publicDirectory();
  return <SurveyWizard eventId={params.eventId} stage={params.stage as Stage} form={form} directory={directory} />;
}
