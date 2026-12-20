import { AdminNav } from '@/components/admin/AdminNav';
import { dbMode } from '@/adapters/db';
import { getSettings } from '@/services/settings';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  return (
    <div className="min-h-screen bg-canvas">
      <AdminNav dbMode={dbMode()} />
      <div className="lg:pl-64">
        {s.time_lock_mode === 'demo' && (
          <div className="bg-gold px-4 py-2 text-center text-[15px] font-bold text-white">展示模式：問卷時間鎖已暫時解除，所有階段皆可填寫（可於「推播與系統設定」關閉）</div>
        )}
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
