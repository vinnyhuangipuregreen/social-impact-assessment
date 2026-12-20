import Link from 'next/link';
import { LogoMark } from '@/components/Logo';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas p-6 text-center">
      <LogoMark size={96} />
      <h1 className="text-[28px]">找不到這個頁面</h1>
      <p className="text-ink-soft">連結可能已失效，或活動代碼輸入錯誤。</p>
      <Link href="/" className="btn-primary">回到首頁</Link>
    </div>
  );
}
