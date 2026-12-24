import type { Metadata, Viewport } from 'next';
import './globals.css';
import { LifecycleProvider } from '@/components/LifecycleProvider';
import { ResponsiveTables } from '@/components/ResponsiveTables';
import { getLifecycle } from '@/services/lifecycle';
import { DEFAULT_LIFECYCLE } from '@/lib/lifecycle';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SIA_PUBLIC_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')),
  title: { default: 'SIA 社會影響力評估平台', template: '%s｜SIA 社會影響力評估' },
  description: '綠色公益基金會 SIA 社會影響力評估平台：T-1～T2 四階段追蹤、SROI 社會投資報酬率計算與影響力儀表板。',
  openGraph: { title: 'SIA 社會影響力評估平台', images: ['/sia-logo.png'] },
};

export const dynamic = 'force-dynamic';

export const viewport: Viewport = { themeColor: '#0B5D27', width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lifecycle = await getLifecycle().catch(() => DEFAULT_LIFECYCLE);
  return (
    <html lang="zh-Hant-TW">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Chiron+GoRound+TC:wght@400..900&family=Noto+Sans+TC:wght@400;700;900&display=swap" rel="stylesheet" />
      </head>
      <body><LifecycleProvider value={lifecycle}>{children}</LifecycleProvider><ResponsiveTables /></body>
    </html>
  );
}
