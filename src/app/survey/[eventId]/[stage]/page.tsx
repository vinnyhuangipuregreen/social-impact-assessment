import { notFound, redirect } from 'next/navigation';
import { getSurveyForm, lookupByInvite } from '@/services/survey';
import { publicDirectory } from '@/services/organization';
import { STAGES, type Stage } from '@/lib/types';
import { SurveyWizard } from './SurveyWizard';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { eventId: string; stage: string } }) {
  return { title: `${params.stage} 問卷`, robots: { index: false } };
}

export default async function SurveyPage({ params, searchParams }: { params: { eventId: string; stage: string }; searchParams: { t?: string } }) {
  if (!STAGES.includes(params.stage as Stage)) notFound();
  const form = await getSurveyForm(params.eventId, params.stage as Stage);
  const t = typeof searchParams.t === 'string' ? searchParams.t : '';
  if (form && form.event.id !== params.eventId) redirect(`/survey/${form.event.id}/${params.stage}${t ? `?t=${encodeURIComponent(t)}` : ''}`); // 舊代碼 → 新代碼
  if (!form) notFound();
  const directory = await publicDirectory();
  // LINE 推播連結：帶入 T0 報名時的手機（遮罩）與參與身分
  const found = params.stage !== 'T0' && t ? await lookupByInvite(params.eventId, params.stage as Stage, t) : null;
  const invite = found ? {
    token: t, masked: found.masked, role: found.role, roleFrom: found.roleFrom, hasBaseline: found.hasBaseline,
    alreadySubmitted: found.alreadySubmitted, lineBound: 'lineBound' in found ? !!found.lineBound : false, bindToken: 'token' in found ? String(found.token ?? '') : '',
  } : null;
  return <SurveyWizard eventId={params.eventId} stage={params.stage as Stage} form={form} directory={directory} invite={invite} />;
}
