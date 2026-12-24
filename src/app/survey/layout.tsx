import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { isEmbed } from '@/lib/embed';
import { EmbedResizer } from '@/components/EmbedResizer';

export default function SurveyLayout({ children }: { children: React.ReactNode }) {
  if (isEmbed()) {
    return (
      <div className="bg-canvas">
        <main className="mx-auto max-w-2xl px-3 py-4 sm:px-4 sm:py-6">{children}</main>
        <EmbedResizer />
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-2xl items-center px-4"><Link href="/"><Logo size={40} /></Link></div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6 sm:py-10">{children}</main>
    </div>
  );
}
