import { SiteHeader, SiteFooter, type BranchIdentity } from '@/components/SiteHeader';
import { getBranchSession } from '@/lib/auth';
import { findPublicBranch } from '@/services/organization';
import { isEmbed } from '@/lib/embed';
import { EmbedResizer } from '@/components/EmbedResizer';

/** 分會登入後，將身分顯示於頂部導覽列 */
async function currentBranch(): Promise<BranchIdentity | null> {
  const s = await getBranchSession();
  if (!s) return null;
  const me = await findPublicBranch(s.code).catch(() => null);
  return { code: s.code, name: me?.name ?? s.name, region: me?.region ?? '' };
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  if (isEmbed()) return <main className="bg-canvas">{children}<EmbedResizer /></main>;
  const branch = await currentBranch();
  return (
    <>
      <SiteHeader branch={branch} />
      <main className="min-h-[60vh]">{children}</main>
      <SiteFooter />
    </>
  );
}
