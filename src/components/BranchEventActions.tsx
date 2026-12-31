'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BarChart3, Eye, Pencil, Trash2 } from 'lucide-react';
import { DeleteEventDialog } from '@/components/admin/DeleteEventDialog';

/** 分會籌備專區：活動的瀏覽、修改、報表、刪除（同後台分會活動管理） */
export function BranchEventActions({ id, name, responses, view = true, report = true, redirect }: {
  id: string; name: string; responses: number; view?: boolean; report?: boolean; redirect?: string;
}) {
  const [del, setDel] = useState(false);
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {view && <Link href={`/branch/events/${id}`} className="btn-outline btn-sm"><Eye className="h-4 w-4" />瀏覽</Link>}
      <Link href={`/branch/events/${id}/edit`} className="btn-outline btn-sm"><Pencil className="h-4 w-4" />修改</Link>
      {report && <Link href={`/branch/events/${id}/report`} className="btn-primary btn-sm"><BarChart3 className="h-4 w-4" />報表</Link>}
      <button type="button" onClick={() => setDel(true)} className="btn-outline btn-sm border-red-300 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" />刪除</button>
      {del && <DeleteEventDialog id={id} name={name} responses={responses} branch apiUrl={`/api/v1/branch/events/${id}`} redirect={redirect} onClose={() => setDel(false)} />}
    </div>
  );
}
