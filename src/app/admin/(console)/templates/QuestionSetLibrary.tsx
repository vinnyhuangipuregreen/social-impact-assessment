'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ClipboardList, Pencil, RotateCcw } from 'lucide-react';
import { CYCLE_LABEL, EVENT_TYPE_LIST, ROLE_OPTIONS, type EventTypeKey } from '@/lib/event-types';
import { STAGES, type Role, type Stage, stageCode } from '@/lib/types';
import { cn, fmtDateTime } from '@/lib/util';

export interface SetCard {
  id: string; event_type: EventTypeKey; stage: Stage; role: Role; count: number; scale: number; required: number;
  updated_at: string; updated_by: string; usage: number;
}

const STAGE_COLOR: Record<Stage, string> = { T0: '#8CC63F', T1: '#4F9A12', T2: '#2A7A22', T3: '#0B5D27' };

export function QuestionSetLibrary({ sets }: { sets: SetCard[] }) {
  const [type, setType] = useState<'' | EventTypeKey>('');
  const [stage, setStage] = useState<'' | Stage | 'closed'>('');
  const [role, setRole] = useState<'' | Role>('');

  const types = EVENT_TYPE_LIST.filter((t) => !type || t.key === type);
  const stages = stage === 'closed' ? [] : STAGES.filter((s) => !stage || s === stage);
  const roles = ROLE_OPTIONS.filter((r) => !role || r.role === role);
  const shown = types.length * stages.length * roles.length;

  return (
    <div className="space-y-6">
      <div className="card grid gap-4 p-5 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
        <div>
          <label className="label" htmlFor="qs-type">活動類型</label>
          <select id="qs-type" className="input min-h-[46px]" value={type} onChange={(e) => setType(e.target.value as '' | EventTypeKey)}>
            <option value="">全部活動類型（{EVENT_TYPE_LIST.length}）</option>
            {EVENT_TYPE_LIST.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="qs-stage">活動狀態（問卷週期）</label>
          <select id="qs-stage" className="input min-h-[46px]" value={stage} onChange={(e) => setStage(e.target.value as '' | Stage | 'closed')}>
            <option value="">全部問卷週期（4）</option>
            {STAGES.map((s) => <option key={s} value={s}>{CYCLE_LABEL[s]}</option>)}
            <option value="closed">已結案（活動成果報表）</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="qs-role">身分角色</label>
          <select id="qs-role" className="input min-h-[46px]" value={role} onChange={(e) => setRole(e.target.value as '' | Role)}>
            <option value="">全部身分角色（2）</option>
            {ROLE_OPTIONS.map((r) => <option key={r.role} value={r.role}>{r.label}</option>)}
          </select>
        </div>
        <button className="btn-outline btn-sm min-h-[46px]" onClick={() => { setType(''); setStage(''); setRole(''); }}><RotateCcw className="h-4 w-4" />清除</button>
      </div>

      {stage === 'closed' ? (
        <div className="card p-8 text-center">
          <ClipboardList className="mx-auto mb-2 h-10 w-10 text-sprout" />
          <p className="text-[17px] font-bold">「已結案」不需要問卷模板</p>
          <p className="mt-1 text-ink-mute">活動結案後改看<b>活動成果報表</b>：到「活動總覽」點活動的「報表」，即可看到 T-1～T2 的回收與影響力變化，並下載 Excel。</p>
          <Link href="/admin/events?phase=closed" className="btn-primary btn-sm mt-4 inline-flex">查看已結案活動</Link>
        </div>
      ) : (
        <>
          <p className="text-[15px] text-ink-mute">顯示 {shown} 份模板（共 {sets.length} 份 = 3 活動類型 × 4 問卷週期 × 2 身分角色）</p>
          {types.map((t) => (
            <section key={t.key} className="card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[21px]">{t.label}</h2>
                <span className="text-[14px] text-ink-mute">已建立 {sets.find((x) => x.event_type === t.key)?.usage ?? 0} 場活動使用</span>
              </div>
              {/* 手機版：依身分角色分組，每個週期一張卡 */}
              <div className="space-y-4 md:hidden">
                {roles.map((r) => (
                  <div key={r.role}>
                    <div className="mb-2 text-[16px] font-bold text-ink">{r.label}</div>
                    <div className="grid grid-cols-2 gap-2">
                      {stages.map((s) => {
                        const c = sets.find((x) => x.event_type === t.key && x.stage === s && x.role === r.role);
                        if (!c) return <div key={s} className="rounded-xl border-2 border-dashed border-line p-3 text-center text-[14px] text-ink-mute">{s} 尚未建立</div>;
                        return (
                          <Link key={s} href={`/admin/templates/sets/${c.id}`} className="rounded-xl border-2 border-line bg-white p-3 active:border-sprout">
                            <div className="mb-1 inline-block rounded-md px-2 py-0.5 text-[12px] font-bold text-white" style={{ background: STAGE_COLOR[s] }}>{stageCode(s)}</div>
                            <div className="text-[13px] font-bold leading-snug text-ink">{CYCLE_LABEL[s]}</div>
                            <div className="mt-1 flex items-baseline justify-between">
                              <span className="text-[22px] font-black tabular-nums">{c.count}<span className="ml-0.5 text-[13px] font-normal text-ink-mute">題</span></span>
                              <Pencil className="h-4 w-4 text-ink-mute" />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <div className="grid min-w-[760px] gap-3" style={{ gridTemplateColumns: `9rem repeat(${stages.length}, minmax(0, 1fr))` }}>
                  <div />
                  {stages.map((s) => (
                    <div key={s} className="rounded-lg px-3 py-2 text-center text-[14px] font-bold text-white" style={{ background: STAGE_COLOR[s] }}>{stageCode(s)} {CYCLE_LABEL[s]}</div>
                  ))}
                  {roles.map((r) => (
                    <div key={r.role} className="contents">
                      <div className="flex items-center text-[16px] font-bold text-ink">{r.label}</div>
                      {stages.map((s) => {
                        const c = sets.find((x) => x.event_type === t.key && x.stage === s && x.role === r.role);
                        if (!c) return <div key={s} className="rounded-xl border-2 border-dashed border-line p-4 text-center text-ink-mute">尚未建立</div>;
                        return (
                          <Link key={s} href={`/admin/templates/sets/${c.id}`}
                            className={cn('group rounded-xl border-2 border-line bg-white p-4 transition hover:border-sprout hover:shadow-md')}>
                            <div className="flex items-baseline justify-between">
                              <span className="text-[28px] font-black tabular-nums text-ink">{c.count}<span className="ml-1 text-[14px] font-normal text-ink-mute">題</span></span>
                              <Pencil className="h-4 w-4 text-ink-mute group-hover:text-forest" />
                            </div>
                            <div className="mt-1 text-[13px] text-ink-mute">量表 {c.scale}・必填 {c.required}</div>
                            <div className="mt-2 text-[12px] text-ink-mute">{fmtDateTime(c.updated_at)} {c.updated_by !== 'system' ? `· ${c.updated_by}` : ''}</div>
                          </Link>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
