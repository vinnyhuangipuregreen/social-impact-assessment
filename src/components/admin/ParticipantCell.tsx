/** 參加者顯示（全後台統一）：第一行遮罩手機，第二行「姓名 · 佛光人 分會」 */
export function participantLine(p: { name?: string; is_fgs?: boolean | number; fgs_branch?: string; supervisor_area?: string }): string {
  return [p.name, p.is_fgs ? `佛光人 ${p.fgs_branch || p.supervisor_area || ''}`.trim() : ''].filter(Boolean).join(' · ');
}

export function ParticipantCell({ phone, name, is_fgs, fgs_branch, supervisor_area, wrap }: {
  phone?: string; name?: string; is_fgs?: boolean | number; fgs_branch?: string; supervisor_area?: string; wrap?: boolean;
}) {
  const line = participantLine({ name, is_fgs, fgs_branch, supervisor_area });
  return (
    <div>
      <div className="font-mono font-bold tabular-nums text-ink">{phone || '—'}</div>
      {line && <div className={wrap ? 'text-[13px] text-ink-mute' : 'whitespace-nowrap text-[13px] text-ink-mute'}>{line}</div>}
    </div>
  );
}
