import { SiteHeader, SiteFooter, type BranchIdentity, type RegionIdentity } from '@/components/SiteHeader';
import { getBranchSession, getRegionSession } from '@/lib/auth';
import { one } from '@/adapters/db';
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

/** 督導區登入後，同樣將身分顯示於頂部導覽列（代號、名稱、區協會） */
async function currentRegion(): Promise<RegionIdentity | null> {
  const s = await getRegionSession();
  if (!s) return null;
  const r = await one<{ code: string; name: string; area: string }>('SELECT code, name, area FROM sia_regions WHERE id = ?', [s.sub]).catch(() => null);
  return { code: r?.code ?? s.code, name: r?.name ?? s.name, area: r?.area ?? '' };
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  if (isEmbed()) return <main className="bg-canvas">{children}<EmbedResizer /></main>;
  const [branch, region] = await Promise.all([currentBranch(), currentRegion()]);
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader branch={branch} region={region} />
      <main className="min-h-[60vh] flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
