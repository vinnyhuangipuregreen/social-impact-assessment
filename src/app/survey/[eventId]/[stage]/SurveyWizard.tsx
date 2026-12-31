'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarCheck, CheckCircle2, Clock, ListChecks, Lock, MessageCircle, Send, ShieldCheck, Smartphone } from 'lucide-react';
import { api } from '@/lib/client';
import type { Answers, Question, Role, Stage, StageQuestions } from '@/lib/types';
import { ROLE_LABEL, STAGE_META } from '@/lib/types';
import type { StageStatus } from '@/lib/timelock';
import { cn, compareRegionName, fmtDate, maskPhone, normalizePhone } from '@/lib/util';
import { validateAnswers } from '@/lib/scoring';
import { LineBindCard, type LineBind } from './LineBindCard';

interface Form {
  event: { id: string; name: string; type: string; event_date: string; location: string; branch_name: string; branch_code: string; region_name: string; scope?: 'branch' | 'region' };
  status: StageStatus;
  schema: { dimensions: { key: string; label: string }[]; stage: StageQuestions };
}

const SCALE_LABELS = ['非常不同意', '不同意', '普通', '同意', '非常同意'];

/** LINE 推播連結帶入的身分（手機僅有遮罩，真實號碼不會傳到瀏覽器） */
export interface Invite {
  token: string; masked: string; role: Role | null; roleFrom: Stage | null; hasBaseline: boolean;
  alreadySubmitted: boolean; lineBound: boolean; bindToken: string;
}

export function SurveyWizard({ eventId, stage, form, directory, invite: inviteProp }: { eventId: string; stage: Stage; form: Form; directory: { code: string; name: string; region: string }[]; invite?: Invite | null }) {
  const regions = useMemo(() => [...new Set(directory.map((d) => d.region))].sort(compareRegionName), [directory]);
  const meta = STAGE_META[stage];
  const isT0 = stage === 'T0';
  const [step, setStep] = useState(-1); // -1 介紹；0 身分；1..n 題目；n+1 確認
  const [listMode, setListMode] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [isFgs, setIsFgs] = useState(false);
  const [area, setArea] = useState('');
  const [fgsBranch, setFgsBranch] = useState('');
  // LINE 推播連結：自動帶入 T0 報名時的手機（遮罩）與參與身分；按「改用其他手機號碼」可取消
  const [invite, setInvite] = useState<Invite | null>(inviteProp ?? null);
  // 在 LINE 連結中修改手機號碼／參與身分（送出後連同基線資料一起更新）
  const [changing, setChanging] = useState(false);
  const [role, setRole] = useState<Role>(inviteProp?.role ?? 'general');
  const [roleLocked, setRoleLocked] = useState(!!(inviteProp?.role && inviteProp.hasBaseline));
  const [roleFrom, setRoleFrom] = useState<Stage | null>(inviteProp?.role ? inviteProp.roleFrom : null);
  const [checking, setChecking] = useState(false);
  const lookedUp = useRef('');
  const [consent, setConsent] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [done, setDone] = useState<null | { token: string; masked: string; lineBound: boolean; already?: boolean; nextSent?: Stage | null }>(null);
  const [lineDone, setLineDone] = useState(false);
  const [lineBind, setLineBind] = useState<null | LineBind>(null);

  const regionBranches = useMemo(() => directory.filter((d) => d.region === area), [directory, area]);
  const questions: Question[] = useMemo(() => {
    const s = form.schema.stage;
    return [...s.common, ...(role === 'cadre' ? s.cadre : s.general)];
  }, [form.schema.stage, role]);

  // 輸入完整手機號碼後立即查詢：T1 之後依此號碼前一個已填階段的身分預先選好
  // 嵌入模式：換頁時通知外層網站捲回 iframe 頂端
  useEffect(() => { window.dispatchEvent(new Event('sia-step')); }, [step, done]);

  useEffect(() => {
    if (isT0 || step !== 0 || invite) return; // LINE 連結帶入或修改中：不依輸入的號碼改身分
    const p = normalizePhone(phone);
    if (!p) {
      if (lookedUp.current) { lookedUp.current = ''; setRoleFrom(null); setRoleLocked(false); }
      return;
    }
    if (lookedUp.current === p) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setChecking(true);
      const r = await api<{ role: Role | null; roleFrom: Stage | null; hasBaseline: boolean; alreadySubmitted: boolean }>(
        `/api/v1/survey/${eventId}/${stage}/lookup`, 'POST', { phone: p });
      if (cancelled) return;
      setChecking(false);
      lookedUp.current = p;
      if (!r.ok) return;
      if (r.data.role) {
        setRole(r.data.role);
        setRoleFrom(r.data.roleFrom);
        setRoleLocked(r.data.hasBaseline);
      } else {
        setRoleFrom(null); setRoleLocked(false);
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [phone, step, isT0, eventId, stage, invite]);

  const total = questions.length;

  if (form.status.state !== 'open') {
    return (
      <div className="card p-8 text-center">
        <Lock className="mx-auto h-14 w-14 text-gold" />
        <h1 className="mt-4 text-[26px]">{form.status.state === 'locked' ? '問卷尚未開放' : '問卷已截止'}</h1>
        <p className="mt-2 text-[18px] text-ink-soft">{form.event.name}｜{meta.label}</p>
        <p className="mt-4 text-[18px]">
          {form.status.state === 'locked'
            ? <>將於 <b className="text-forest">{fmtDate(form.status.opensOn!)}</b> 自動開放（還有 {form.status.daysUntilOpen} 天），屆時會推播提醒您。</>
            : <>填寫期間已於 {fmtDate(form.status.closesOn)} 結束，感謝您的關心與參與！</>}
        </p>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-5">
      <div className="card p-8 text-center">
        <CheckCircle2 className="mx-auto h-16 w-16 text-sprout" />
        <h1 className="mt-4 text-[28px]">{done.already ? '您已完成這份問卷' : '感謝您的填寫！'}</h1>
        <p className="mt-2 text-[18px] text-ink-soft">{form.event.name}</p>
        <p className="text-[18px] text-ink-soft">{meta.label}{done.already ? '先前已送出，無須重複填寫' : '已完成'}</p>
        <p className="mt-1 text-ink-mute">識別手機：{done.masked}</p>
        {stage !== 'T3' && (
          <div className="mx-auto mt-6 max-w-md rounded-2xl bg-forest-50 p-5 text-left">
            <div className="flex items-center gap-2 font-bold text-forest"><CalendarCheck className="h-5 w-5" />接下來的追蹤</div>
            <p className="mt-1 text-[16px] text-ink-soft">
              {done.nextSent
                ? <>已將 <b>{done.nextSent} {STAGE_META[done.nextSent].short}問卷</b>傳送到您的 LINE，可以接著填寫，謝謝您持續陪伴這段改變的旅程。</>
                : isT0 ? `活動當天請掃描現場 QR Code 填寫 T1 問卷；之後在「${STAGE_META.T2.short}」與「${STAGE_META.T3.short}」追蹤時會再邀請您分享改變。` : '系統會在下一階段開放時通知您，謝謝您持續陪伴這段改變的旅程。'}
            </p>
          </div>
        )}
        {lineBind ? (
          <LineBindCard bind={lineBind} />
        ) : !done.lineBound && !lineDone ? (
          <button className="btn mt-6 w-full max-w-md bg-[#06C755] text-white hover:bg-[#05b14c]" disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await api<({ mode: 'line' } & LineBind) | { mode: 'mock' }>('/api/v1/survey/line-bind', 'POST', { token: done.token });
              setBusy(false);
              if (!r.ok) return setNotice(r.error.message);
              if (r.data.mode === 'line') setLineBind(r.data); else setLineDone(true);
            }}>
            <MessageCircle className="h-5 w-5" />綁定 LINE 接收追蹤提醒
          </button>
        ) : (
          <p className="mt-6 font-bold text-sprout-700">✓ 已綁定 LINE 追蹤提醒</p>
        )}
        {notice && <p className="err mt-2">{notice}</p>}
      </div>
      <section aria-label="官方 LINE 設定說明">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/api/v1/public/line-guide" alt="LINE 追蹤提醒：01 加入官方 LINE 好友，搜尋 LINE ID @570jblgr；02 保持通知開啟，請勿關閉通知，以免錯過重要提醒。完成設定後，即可接收 永續影響力評估後續追蹤通知。"
          className="mx-auto h-auto w-full rounded-2xl border border-line shadow-card" loading="lazy" />
      </section>
      </div>
    );
  }

  function setAns(id: string, v: string | number | string[], autoNext = false) {
    setAnswers((a) => ({ ...a, [id]: v }));
    setErrors((e) => { const n = { ...e }; delete n[id]; return n; });
    if (autoNext && !listMode) setTimeout(() => setStep((s) => Math.min(s + 1, total + 1)), 260);
  }

  /** 已填寫過：若有下一個開放中的問卷，推播到 LINE（完成頁顯示「已傳送到您的 LINE」） */
  async function pushNextIfAny(by: { phone?: string; invite?: string }) {
    const r = await api<{ nextSent: Stage | null }>(`/api/v1/survey/${eventId}/${stage}/next`, 'POST', by);
    if (r.ok && r.data.nextSent) setDone((d) => (d ? { ...d, nextSent: r.data.nextSent } : d));
  }

  async function identityNext() {
    if (invite && changing) {
      const p = normalizePhone(phone);
      if (!p) return setErrors({ phone: '請輸入 09 開頭的 10 碼手機號碼' });
      setErrors({});
      if (invite.alreadySubmitted) {
        setDone({ token: invite.bindToken, masked: invite.masked, lineBound: invite.lineBound, already: true });
        if (invite.lineBound) void pushNextIfAny({ invite: invite.token });
        return;
      }
      setNotice('');
      setStep(listMode ? total + 1 : 1);
      return;
    }
    if (invite) {
      // 已由 LINE 連結帶入身分：已填寫過就直接顯示完成畫面
      if (invite.alreadySubmitted) {
        setDone({ token: invite.bindToken, masked: invite.masked, lineBound: invite.lineBound, already: true });
        if (invite.lineBound) void pushNextIfAny({ invite: invite.token });
        return;
      }
      setNotice('');
      if (!invite.hasBaseline) setNotice('系統未找到您在本活動的報名紀錄，仍可填寫，資料將另行標記。');
      setStep(listMode ? total + 1 : 1);
      return;
    }
    const errs: Record<string, string> = {};
    const p = normalizePhone(phone);
    if (!p) errs.phone = '請輸入 09 開頭的 10 碼手機號碼';
    if (isT0 && !name.trim()) errs.name = '請輸入姓名或暱稱';
    if (isT0 && !consent) errs.consent = '請勾選同意後繼續';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const r = await api<{ known: boolean; masked: string; role: Role | null; roleFrom: Stage | null; hasBaseline: boolean; alreadySubmitted: boolean; lineBound?: boolean; token?: string }>(`/api/v1/survey/${eventId}/${stage}/lookup`, 'POST', { phone });
    setBusy(false);
    if (!r.ok) return setErrors({ phone: r.error.message });
    // 已填寫過：直接顯示完成畫面，尚未綁定 LINE 者可再次取得綁定碼
    if (r.data.alreadySubmitted) {
      setNotice('');
      setDone({ token: r.data.token ?? '', masked: r.data.masked, lineBound: !!r.data.lineBound, already: true });
      if (r.data.lineBound) void pushNextIfAny({ phone });
      return;
    }
    setNotice('');
    // 預設帶入前一個已填階段的身分；有 T0 基線時鎖定（確保前後測比較一致），否則可修改
    setRoleFrom(null); setRoleLocked(false);
    if (!isT0 && r.data.role) {
      setRole(r.data.role);
      setRoleFrom(r.data.roleFrom);
      setRoleLocked(r.data.hasBaseline);
    }
    if (!isT0 && !r.data.hasBaseline) setNotice('系統未找到您在本活動的報名紀錄，仍可填寫，資料將另行標記。');
    setStep(listMode ? total + 1 : 1);
  }

  async function submit() {
    const errs = validateAnswers(questions, answers);
    if (Object.keys(errs).length) {
      setErrors(errs);
      if (!listMode) setStep(questions.findIndex((q) => errs[q.id]) + 1);
      return;
    }
    setBusy(true);
    const r = await api<{ token: string; masked: string; lineBound: boolean; nextSent: Stage | null }>(`/api/v1/survey/${eventId}/${stage}`, 'POST', {
      phone: invite && !changing ? '' : phone, invite: invite?.token, change_identity: !!(invite && changing), name, role, is_fgs: isFgs, supervisor_area: area, fgs_branch: fgsBranch, consent, answers,
    });
    setBusy(false);
    if (!r.ok) {
      // 連結過期：改回輸入手機號碼
      if (r.error.code === 'INVITE_EXPIRED') { setInvite(null); setChanging(false); setRoleLocked(false); setRoleFrom(null); setStep(0); }
      if (r.error.code === 'PHONE_IN_USE') setStep(0);
      if (r.error.fields) setErrors(r.error.fields);
      setNotice(r.error.message);
      return;
    }
    setDone(r.data);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const progress = step <= 0 ? 0 : Math.round((Math.min(step, total) / total) * 100);

  // 介紹頁
  if (step === -1) {
    return (
      <div className="card overflow-hidden">
        <div className="bg-forest px-6 py-8 text-white sm:px-8">
          <div className="text-[15px] font-bold tracking-[0.25em] text-gold">{meta.label}</div>
          <h1 className="mt-2 text-[28px] text-white">{form.event.name}</h1>
          <p className="mt-2 text-white/80">主辦：{form.event.scope === 'region' ? '督導區聯合活動' : `${form.event.branch_name}（${form.event.region_name}）`}</p>
          <p className="text-white/80">{fmtDate(form.event.event_date)} {form.event.location && `· ${form.event.location}`}</p>
        </div>
        <div className="space-y-4 p-6 sm:p-8">
          <div className="flex items-start gap-3"><Clock className="mt-1 h-6 w-6 shrink-0 text-sprout" /><p className="text-[18px]">約需 <b>3～5 分鐘</b>，共 {form.schema.stage.common.length + Math.max(form.schema.stage.general.length, form.schema.stage.cadre.length)} 題左右。</p></div>
          <div className="flex items-start gap-3"><Smartphone className="mt-1 h-6 w-6 shrink-0 text-sprout" /><p className="text-[18px]">請使用<b>同一支手機號碼</b>填寫各階段問卷，系統才能串聯您的改變歷程。</p></div>
          <div className="flex items-start gap-3"><ShieldCheck className="mt-1 h-6 w-6 shrink-0 text-sprout" /><p className="text-[18px]">手機號碼經加密雜湊處理，畫面僅顯示遮罩（如 0912-***-678），不會用於其他用途。</p></div>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-canvas p-4">
            <input type="checkbox" className="h-6 w-6 accent-forest" checked={listMode} onChange={(e) => setListMode(e.target.checked)} />
            <span className="text-[17px]"><ListChecks className="mr-1 inline h-5 w-5 text-forest" />我想一次看到全部題目（分段式填寫）</span>
          </label>
          <button className="btn-primary w-full text-[19px]" onClick={() => setStep(0)}>開始填寫<ArrowRight className="h-5 w-5" /></button>
        </div>
      </div>
    );
  }

  const header = (
    <div className="mb-5">
      {/* 活動資訊：填寫過程每一頁都顯示，讓填答者隨時確認是哪一場活動、哪一份問卷 */}
      <div className="mb-4 rounded-2xl bg-forest px-5 py-4 text-white sm:px-6 sm:py-5">
        <div className="text-[13px] font-bold tracking-[0.2em] text-gold sm:text-[14px]">{meta.label}</div>
        <div className="mt-1 text-[19px] font-bold leading-snug sm:text-[22px]">{form.event.name}</div>
        <div className="mt-1 text-[14px] text-white/80 sm:text-[15px]">
          主辦：{form.event.scope === 'region' ? '督導區聯合活動' : `${form.event.branch_name}（${form.event.region_name}）`}
          <span className="block sm:inline sm:before:mx-2 sm:before:content-['·']">{fmtDate(form.event.event_date)}{form.event.location && ` · ${form.event.location}`}</span>
        </div>
      </div>
      <div className="mb-2 flex items-center justify-between text-[15px] font-bold text-ink-soft">
        <span>填寫進度</span>
        {step >= 1 && !listMode && <span>{Math.min(step, total)} / {total}</span>}
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-sprout transition-all" style={{ width: `${listMode && step > 0 ? 100 : progress}%` }} /></div>
    </div>
  );

  // 身分頁
  if (step === 0) {
    return (
      <div>
        {header}
        <div className="card space-y-5 p-6 sm:p-8">
          <h2 className="text-[24px]">{isT0 ? '報名資料' : '請確認您的身分'}</h2>
          <div>
            <label className="label" htmlFor="phone">手機號碼（唯一識別碼）*</label>
            {invite && !changing ? (
              <>
                <div id="phone" className="input flex items-center justify-between gap-3 bg-forest-50 text-[20px] tracking-wider">
                  <span className="font-bold text-forest">{invite.masked}</span>
                  <span className="whitespace-nowrap text-[14px] tracking-normal text-forest">✓ 已由 LINE 帶入</span>
                </div>
                <p className="hint">這是您報名基線問卷時的手機號碼。
                  <button type="button" className="ml-1 font-bold text-forest underline" onClick={() => { setChanging(true); setRoleLocked(false); setRoleFrom(null); setPhone(''); }}>手機號碼或身分有變更？點此修改</button>
                </p>
              </>
            ) : (
              <>
                <input id="phone" className="input text-[20px] tracking-wider" type="tel" inputMode="numeric" autoComplete="tel" placeholder="0912345678"
                  value={phone} onChange={(e) => { setPhone(e.target.value); setErrors((x) => ({ ...x, phone: '' })); }} />
                {checking && <p className="hint">正在查詢此號碼先前的填寫紀錄…</p>}
                {normalizePhone(phone) && <p className="hint">將以 {maskPhone(phone)} 顯示</p>}
                {invite && changing && (
                  <div className="mt-2 rounded-xl bg-gold-50 px-4 py-3 text-[15px] text-ink-soft">
                    原本的手機號碼是 <b>{invite.masked}</b>。送出問卷後，基線問卷的手機號碼與參與身分會一起更新，之後的追蹤推播與問卷都依新資料帶入。
                    <button type="button" className="ml-1 font-bold text-forest underline" onClick={() => {
                      setChanging(false); setPhone(''); setErrors({});
                      setRole(invite.role ?? 'general'); setRoleLocked(!!(invite.role && invite.hasBaseline)); setRoleFrom(invite.role ? invite.roleFrom : null);
                    }}>取消修改</button>
                  </div>
                )}
              </>
            )}
            {errors.phone && <p className="err">{errors.phone}</p>}
          </div>
          {isT0 && (
            <>
              <div>
                <label className="label" htmlFor="name">姓名或暱稱 *</label>
                <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} />
                {errors.name && <p className="err">{errors.name}</p>}
              </div>
              <div className="rounded-xl border-2 border-line p-4">
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" className="h-6 w-6 accent-forest" checked={isFgs} onChange={(e) => setIsFgs(e.target.checked)} />
                  <span className="text-[18px] font-bold">我是佛光人</span>
                </label>
                {isFgs && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="area">督導區（選填）</label>
                      <select id="area" className="input" value={area} onChange={(e) => { setArea(e.target.value); setFgsBranch(''); }}>
                        <option value="">請選擇督導區</option>{regions.map((r) => <option key={r}>{r}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor="fgsb">分會名稱（選填）</label>
                      <select id="fgsb" className="input" value={fgsBranch} onChange={(e) => setFgsBranch(e.target.value)} disabled={!area}>
                        <option value="">{area ? `請選擇分會（${regionBranches.length} 個）` : '請先選擇督導區'}</option>
                        {regionBranches.map((b) => <option key={b.code} value={`${b.code} ${b.name}`}>{b.code} {b.name}</option>)}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
          <div>
            <span className="label">參與身分 *</span>
            {roleLocked ? (
              <p className="rounded-xl bg-forest-50 px-4 py-3 text-forest">已帶入您報名時的身分：<b>{ROLE_LABEL[role]}</b></p>
            ) : (
              <>
              {roleFrom && (
                <p className="mb-2 rounded-xl bg-forest-50 px-4 py-2 text-[15px] text-forest">
                  已依您 {roleFrom} {STAGE_META[roleFrom].short}問卷的身分預先選好，如有變動可重新選擇。
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                {(['general', 'cadre'] as Role[]).map((r) => (
                  <button key={r} type="button" onClick={() => setRole(r)}
                    className={cn('min-h-[64px] rounded-xl border-2 text-[18px] font-bold transition', role === r ? 'border-forest bg-forest text-white' : 'border-line bg-white hover:border-sprout')}>
                    {ROLE_LABEL[r]}
                  </button>
                ))}
              </div>
              </>
            )}
          </div>
          {isT0 && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-canvas p-4">
              <input type="checkbox" className="mt-1 h-6 w-6 shrink-0 accent-forest" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span className="text-[16px]">我同意綠色公益基金會蒐集本問卷資料，僅用於永續影響力評估與後續{STAGE_META.T2.short}、{STAGE_META.T3.short}追蹤提醒；手機號碼將加密處理。</span>
            </label>
          )}
          {errors.consent && <p className="err">{errors.consent}</p>}
          {notice && <p className="rounded-xl bg-gold-50 px-4 py-3 text-[16px] font-bold text-[#6B5314]">{notice}</p>}
          <div className="flex gap-3">
            <button className="btn-outline" onClick={() => setStep(-1)}><ArrowLeft className="h-5 w-5" />上一步</button>
            <button className="btn-primary flex-1" onClick={identityNext} disabled={busy}>{busy ? '確認中…' : '下一步'}<ArrowRight className="h-5 w-5" /></button>
          </div>
        </div>
      </div>
    );
  }

  // 分段式（全部題目）或 確認頁
  if (listMode || step > total) {
    return (
      <div>
        {header}
        <div className="space-y-4">
          {listMode && questions.map((q, i) => (
            <div key={q.id} className="card p-5 sm:p-6"><QuestionView q={q} index={i + 1} value={answers[q.id]} error={errors[q.id]} onChange={(v) => setAns(q.id, v)} /></div>
          ))}
          {!listMode && (
            <div className="card p-6 sm:p-8">
              <h2 className="text-[24px]">確認送出</h2>
              <p className="mt-2 text-[18px] text-ink-soft">您已完成 {questions.filter((q) => answers[q.id] !== undefined && answers[q.id] !== '').length} / {total} 題，可返回修改或直接送出。</p>
            </div>
          )}
          {notice && <p className="rounded-xl bg-gold-50 px-4 py-3 text-[16px] font-bold text-[#6B5314]">{notice}</p>}
          <div className="flex gap-3">
            <button className="btn-outline" onClick={() => setStep(listMode ? 0 : total)}><ArrowLeft className="h-5 w-5" />上一步</button>
            <button className="btn-sprout flex-1 text-[19px]" onClick={submit} disabled={busy}><Send className="h-5 w-5" />{busy ? '送出中…' : '確認送出'}</button>
          </div>
        </div>
      </div>
    );
  }

  // 一步一題
  const q = questions[step - 1];
  return (
    <div>
      {header}
      <div className="card p-6 sm:p-8">
        <QuestionView q={q} index={step} value={answers[q.id]} error={errors[q.id]} onChange={(v, auto) => setAns(q.id, v, auto)} />
        <div className="mt-8 flex gap-3">
          <button className="btn-outline" onClick={() => setStep(step - 1)}><ArrowLeft className="h-5 w-5" />上一題</button>
          <button className="btn-primary flex-1" onClick={() => {
            const e = validateAnswers([q], answers);
            if (e[q.id]) return setErrors({ ...errors, ...e });
            setStep(step + 1);
          }}>{step === total ? '前往確認' : q.required ? '下一題' : answers[q.id] ? '下一題' : '略過'}<ArrowRight className="h-5 w-5" /></button>
        </div>
      </div>
    </div>
  );
}

function QuestionView({ q, index, value, error, onChange }: {
  q: Question; index: number; value: Answers[string] | undefined; error?: string; onChange: (v: string | number | string[], autoNext?: boolean) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-5 text-[21px] font-bold leading-snug sm:text-[23px]">
        <span className="mr-2 text-sprout">Q{index}.</span>{q.label}{q.required && <span className="ml-1 text-red-600">*</span>}
      </legend>
      {q.help && <p className="-mt-3 mb-4 text-ink-mute">{q.help}</p>}
      {q.type === 'scale' && (
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" onClick={() => onChange(n, true)} aria-pressed={value === n}
              className={cn('flex min-h-[84px] flex-col items-center justify-center rounded-xl border-2 transition', value === n ? 'border-forest bg-forest text-white' : 'border-line bg-white hover:border-sprout')}>
              <span className="text-[26px] font-black">{n}</span>
              <span className={cn('text-[12px] leading-tight sm:text-[14px]', value === n ? 'text-white/90' : 'text-ink-mute')}>{SCALE_LABELS[n - 1]}</span>
            </button>
          ))}
        </div>
      )}
      {q.type === 'single' && (
        <div className="grid gap-3">
          {(q.options ?? []).map((o) => (
            <button key={o} type="button" onClick={() => onChange(o, true)} aria-pressed={value === o}
              className={cn('min-h-[60px] rounded-xl border-2 px-5 text-left text-[18px] font-bold transition', value === o ? 'border-forest bg-forest text-white' : 'border-line bg-white hover:border-sprout')}>{o}</button>
          ))}
        </div>
      )}
      {q.type === 'multi' && (
        <div className="grid gap-3">
          {(q.options ?? []).map((o) => {
            const arr = Array.isArray(value) ? value : [];
            const on = arr.includes(o);
            return (
              <button key={o} type="button" onClick={() => onChange(on ? arr.filter((x) => x !== o) : [...arr, o])} aria-pressed={on}
                className={cn('flex min-h-[60px] items-center gap-3 rounded-xl border-2 px-5 text-left text-[18px] font-bold transition', on ? 'border-sprout bg-sprout-50 text-forest' : 'border-line bg-white hover:border-sprout')}>
                <span className={cn('flex h-6 w-6 items-center justify-center rounded-md border-2', on ? 'border-sprout bg-sprout text-white' : 'border-line')}>{on && '✓'}</span>{o}
              </button>
            );
          })}
        </div>
      )}
      {q.type === 'text' && (
        <textarea className="input min-h-[140px] py-3" maxLength={1000} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="請輸入…" />
      )}
      {q.type === 'number' && (
        <div className="flex items-center gap-3">
          <input type="number" inputMode="numeric" className="input max-w-[200px] text-[22px]" min={q.min} max={q.max}
            value={value === undefined ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
          {q.unit && <span className="text-[19px] font-bold text-ink-soft">{q.unit}</span>}
        </div>
      )}
      {error && <p className="err mt-3" role="alert">{error}</p>}
    </fieldset>
  );
}
