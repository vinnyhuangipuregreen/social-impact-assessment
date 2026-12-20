import { adminPasswordConfigured } from '@/lib/auth';
import { getSettings } from '@/services/settings';
import { AdminLoginForm } from './AdminLoginForm';
import { Logo } from '@/components/Logo';

export const dynamic = 'force-dynamic';
export const metadata = { title: '管理後台登入' };

export default async function AdminLogin({ searchParams }: { searchParams: { next?: string } }) {
  const s = await getSettings();
  const hint = !adminPasswordConfigured() && s.demo_hints === 'true';
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-forest to-forest-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center rounded-2xl bg-white/95 py-4"><Logo size={56} /></div>
        <AdminLoginForm next={searchParams.next && searchParams.next.startsWith('/admin') ? searchParams.next : '/admin'} hint={hint} />
      </div>
    </div>
  );
}
