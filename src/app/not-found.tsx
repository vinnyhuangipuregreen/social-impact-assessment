import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas p-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/sia-logo-square.svg" alt="永續影響力評估" width={1000} height={1000} className="h-auto w-[180px]" />
      <h1 className="text-[28px]">找不到這個頁面</h1>
      <p className="text-ink-soft">連結可能已失效，或活動代碼輸入錯誤。</p>
      <Link href="/" className="btn-primary">回到首頁</Link>
    </div>
  );
}
