'use client';
import { useState } from 'react';
import Link from 'next/link';
import { BarChart3, Pencil, Trash2, Users } from 'lucide-react';
import { DeleteEventDialog } from '@/components/admin/DeleteEventDialog';

export function EventActions({ id, name, responses, report = true, editHref, reportHref, regsHref, redirect = '/admin/events', region = false }: {
  id: string; name: string; responses: number; report?: boolean; editHref?: string; reportHref?: string; redirect?: string; region?: boolean;
  /** 督導區活動：團報名單頁（放在修改右邊） */
  regsHref?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={editHref ?? `/admin/events/${id}/edit`} className="btn-outline btn-sm"><Pencil className="h-4 w-4" />修改</Link>
      {regsHref && <Link href={regsHref} className="btn-outline btn-sm"><Users className="h-4 w-4" />團報名單</Link>}
      {report && <Link href={reportHref ?? `/admin/events/${id}/report`} className="btn-primary btn-sm"><BarChart3 className="h-4 w-4" />報表</Link>}
      <button type="button" onClick={() => setOpen(true)} className="btn-outline btn-sm border-red-300 text-red-700 hover:bg-red-50"><Trash2 className="h-4 w-4" />刪除</button>
      {open && <DeleteEventDialog id={id} name={name} responses={responses} onClose={() => setOpen(false)} redirect={redirect} region={region} />}
    </div>
  );
}
