'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { cn, fmtNum } from '@/lib/util';
import type { ImportPreview } from '@/services/branch-import';

type Result = ImportPreview & { mode: 'preview' | 'apply'; fileName: string };
type Fail = { message: string; details?: string[] };

async function send(file: File, mode: 'preview' | 'apply'): Promise<{ ok: true; data: Result } | { ok: false; error: Fail }> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('mode', mode);
  try {
    const res = await fetch('/api/v1/admin/branches/import', { method: 'POST', body: fd, cache: 'no-store' });
    const j = await res.json().catch(() => null);
    if (!j) return { ok: false, error: { message: `伺服器回應異常（${res.status}）` } };
    return j;
  } catch { return { ok: false, error: { message: '網路連線失敗，請稍後再試' } }; }
}

/** 批次上傳分會帳號：先預覽異動，確認後才寫入 */
export function ImportPanel() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [fail, setFail] = useState<Fail | null>(null);

  const reset = () => { setFile(null); setRes(null); setFail(null); if (input.current) input.current.value = ''; };
  async function preview(f: File) {
    setFile(f); setRes(null); setFail(null); setBusy(true);
    const r = await send(f, 'preview');
    setBusy(false);
    if (r.ok) setRes(r.data); else setFail(r.error);
  }
  async function apply() {
    if (!file || !res) return;
    const n = res.created.length + res.updated.length + res.reactivated.length + res.deactivated.length;
    if (!confirm(`確定要匯入「${file.name}」嗎？\n新增 ${res.created.length}、更新 ${res.updated.length}、恢復啟用 ${res.reactivated.length}、停用 ${res.deactivated.length}，共 ${n} 筆異動。\n已核發的登入驗證碼會保留。`)) return;
    setBusy(true);
    const r = await send(file, 'apply');
    setBusy(false);
    if (r.ok) { setRes(r.data); router.refresh(); } else setFail(r.error);
  }

  const sample = <a href="/api/v1/admin/branches/sample" download className="btn-ghost btn-sm min-h-[44px]"><Download className="h-4 w-4" />分會帳號範例檔案</a>;
  if (!open) return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-outline btn-sm min-h-[44px]" onClick={() => setOpen(true)}><Upload className="h-4 w-4" />批次上傳分會帳號</button>
      {sample}
    </div>
  );

  const changes = res ? res.created.length + res.updated.length + res.reactivated.length + res.deactivated.length : 0;
  return (
    <div className="card w-full space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[20px]"><FileSpreadsheet className="h-5 w-5 text-forest" />批次上傳分會帳號</h2>
          <p className="mt-1 text-[14px] text-ink-mute">格式同「分會帳號_20261224.xlsx」：第一列為 區域、督導區代號、隸屬督委會名稱、隸屬團體名稱、分會編號、分會名稱、分會信箱。分會編號的前綴 ACH0 會自動去除；分會信箱可以是公式（如 =RIGHT(E2,4)&amp;&quot;@blia.org.tw&quot;），但請用 Excel 存檔後再上傳。</p>
          <div className="mt-2">{sample}</div>
        </div>
        <button onClick={() => { reset(); setOpen(false); }} className="rounded-lg p-1 text-ink-mute hover:bg-canvas" aria-label="關閉"><X className="h-5 w-5" /></button>
      </div>
      <ul className="grid gap-1 rounded-xl bg-canvas p-3 text-[14px] text-ink-soft sm:grid-cols-2">
        <li>・資料相同：不重複新增，維持不變</li>
        <li>・資料有異動：更新，並記錄更新日期</li>
        <li>・表格沒有、系統有：設為停用，並記錄停用日期</li>
        <li>・已核發的驗證碼、活動與問卷資料：一律保留</li>
      </ul>

      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) preview(f); }} />
        <button className="btn-primary btn-sm" onClick={() => input.current?.click()} disabled={busy}><Upload className="h-4 w-4" />{file ? '重新選擇檔案' : '選擇 Excel 檔案'}</button>
        {file && <span className="text-[15px] text-ink-soft">{file.name}</span>}
        {busy && <span className="text-[15px] text-ink-mute">處理中…</span>}
      </div>

      {fail && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-[15px] text-red-700">
          <div className="font-bold">{fail.message}</div>
          {fail.details && fail.details.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[14px]">{fail.details.map((d, i) => <li key={i}>{d}</li>)}</ul>}
        </div>
      )}

      {res && (
        <div className="space-y-3">
          {res.mode === 'apply' ? (
            <div className="flex items-center gap-2 rounded-xl bg-sprout-50 px-4 py-3 font-bold text-[#2F5203]"><CheckCircle2 className="h-5 w-5" />匯入完成：{res.fileName}（共 {fmtNum(res.total)} 筆）</div>
          ) : (
            <div className="text-[15px] font-bold text-ink">預覽：{res.fileName}（共 {fmtNum(res.total)} 筆）— 尚未寫入，請確認後按「確認匯入」</div>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {([['新增', res.created.length, 'text-forest'], ['更新', res.updated.length, 'text-[#8a6a12]'], ['恢復啟用', res.reactivated.length, 'text-forest'],
              ['停用', res.deactivated.length, 'text-red-700'], ['未異動', res.unchanged, 'text-ink-mute'], ['新增督導區', res.regionsCreated.length, 'text-forest']] as const).map(([l, n, c]) => (
              <div key={l} className="rounded-xl border border-line bg-white p-3"><div className="text-[13px] text-ink-mute">{l}</div><div className={cn('text-[22px] font-black tabular-nums', c)}>{fmtNum(n)}</div></div>
            ))}
          </div>
          {res.warnings.map((w, i) => <p key={i} className="flex items-start gap-1.5 rounded-xl bg-gold-50 px-4 py-2.5 text-[15px] font-bold text-[#6B5314]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{w}</p>)}
          <Detail title="新增" items={res.created.map((c) => `${c.code} ${c.name}（${c.region}）`)} />
          <Detail title="更新" items={res.updated.map((u) => `${u.code} ${u.name}：${u.fields.join('；')}`)} />
          <Detail title="恢復啟用" items={res.reactivated.map((c) => `${c.code} ${c.name}`)} />
          <Detail title="停用" items={res.deactivated.map((d) => `${d.code} ${d.name}${d.events ? `（${d.events} 場活動）` : ''}${d.login ? '（已開通）' : ''}`)} />
          <Detail title="手動停用中（維持停用）" items={res.keptManualOff.map((c) => `${c.code} ${c.name}`)} />
          <Detail title="新增督導區" items={res.regionsCreated} />
          {res.mode === 'preview' && (
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" onClick={apply} disabled={busy || changes === 0}>{changes === 0 ? '資料與系統一致，不需匯入' : `確認匯入（${fmtNum(changes)} 筆異動）`}</button>
              <button className="btn-ghost" onClick={reset} disabled={busy}>取消</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Detail({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <details className="rounded-xl border border-line bg-white px-4 py-2.5 text-[14px]">
      <summary className="cursor-pointer font-bold text-ink">{title}（{fmtNum(items.length)}）</summary>
      <ul className="mt-2 max-h-64 space-y-0.5 overflow-y-auto text-ink-soft">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </details>
  );
}
