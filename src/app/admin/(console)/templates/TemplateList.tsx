'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Copy, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { api } from '@/lib/client';
import { fmtDateTime } from '@/lib/util';

interface Item { id: string; name: string; year: number; description: string; active: boolean; usage: number; updated_at: string; counts: number[] }

export function TemplateList({ items }: { items: Item[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [name, setName] = useState('');
  const [year, setYear] = useState(new Date().getFullYear() + 1);

  async function act(p: Promise<{ ok: boolean; error?: { message: string } }>) {
    const r = await p;
    setMsg(r.ok ? '' : r.error?.message ?? '操作失敗');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form className="card flex flex-wrap items-end gap-3 p-5" onSubmit={async (e) => {
        e.preventDefault();
        const r = await api<{ id: string }>('/api/v1/admin/templates', 'POST', { name, year, description: '', active: false });
        if (r.ok) router.push(`/admin/templates/${r.data.id}`); else setMsg(r.error.message);
      }}>
        <div className="min-w-[240px] flex-1"><label className="label">新模板名稱</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：2027 標準公益版" /></div>
        <div className="w-32"><label className="label">年度</label><input type="number" className="input" value={year} onChange={(e) => setYear(Number(e.target.value))} /></div>
        <button className="btn-primary" disabled={!name.trim()}><Plus className="h-5 w-5" />新增模板</button>
      </form>
      {msg && <p className="err">{msg}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((t) => (
          <div key={t.id} className="card p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`badge ${t.active ? 'bg-sprout-50 text-sprout-700' : 'bg-gray-100 text-ink-mute'}`}>{t.active ? '啟用中' : '已停用'}</span>
                  <span className="text-[14px] text-ink-mute">{t.year} 年度 · {t.id}</span>
                </div>
                <h3 className="mt-1 text-[20px]">{t.name}</h3>
                <p className="text-[15px] text-ink-soft">{t.description || '（無說明）'}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center">
              {t.counts.map((c, i) => <div key={i} className="rounded-lg bg-canvas py-2"><div className="text-[13px] font-bold text-ink-mute">T{i}</div><div className="text-[18px] font-black">{c} 題</div></div>)}
            </div>
            <div className="mt-2 text-[13px] text-ink-mute">已被 {t.usage} 場活動使用 · 更新於 {fmtDateTime(t.updated_at)}</div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/admin/templates/${t.id}`} className="btn-primary btn-sm"><Pencil className="h-4 w-4" />編輯</Link>
              <button className="btn-outline btn-sm" onClick={() => act(api(`/api/v1/admin/templates/${t.id}`, 'POST', { action: 'duplicate' }))}><Copy className="h-4 w-4" />複製</button>
              <button className="btn-outline btn-sm" onClick={() => act(api(`/api/v1/admin/templates/${t.id}`, 'POST', { action: 'toggle', active: !t.active }))}><Power className="h-4 w-4" />{t.active ? '停用' : '啟用'}</button>
              {t.usage === 0 && <button className="btn-ghost btn-sm text-red-700" onClick={() => { if (confirm(`確定刪除「${t.name}」？此動作無法復原。`)) act(api(`/api/v1/admin/templates/${t.id}`, 'DELETE')); }}><Trash2 className="h-4 w-4" />刪除</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
