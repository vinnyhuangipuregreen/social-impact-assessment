import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, BRANCH_COOKIE, REGION_COOKIE, verifySession } from '@/lib/session';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 嵌入模式（WordPress 等外部網站以 iframe 嵌入）：?embed=1 時隱藏頁首頁尾
  if (pathname === '/impact' || pathname.startsWith('/survey/')) {
    const headers = new Headers(req.headers);
    headers.delete('x-sia-embed');
    if (req.nextUrl.searchParams.get('embed') === '1') headers.set('x-sia-embed', '1');
    return NextResponse.next({ request: { headers } });
  }

  if (pathname.startsWith('/api/v1/admin')) {
    const s = await verifySession(req.cookies.get(ADMIN_COOKIE)?.value, 'admin');
    if (!s) return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: '請先登入管理後台' } }, { status: 401 });
  }
  if (pathname.startsWith('/api/v1/branch')) {
    const s = await verifySession(req.cookies.get(BRANCH_COOKIE)?.value, 'branch');
    if (!s) return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: '請先以分會代碼登入' } }, { status: 401 });
  }
  if (pathname.startsWith('/api/v1/region')) {
    const s = await verifySession(req.cookies.get(REGION_COOKIE)?.value, 'region');
    if (!s) return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: '請先以督導區代號登入' } }, { status: 401 });
  }
  if (pathname.startsWith('/region/')) {
    const s = await verifySession(req.cookies.get(REGION_COOKIE)?.value, 'region');
    if (!s) return NextResponse.redirect(new URL('/region', req.url));
  }
  if (pathname.startsWith('/admin') && pathname !== '/admin/login') {
    const s = await verifySession(req.cookies.get(ADMIN_COOKIE)?.value, 'admin');
    if (!s) return NextResponse.redirect(new URL(`/admin/login?next=${encodeURIComponent(pathname)}`, req.url));
  }
  if (pathname.startsWith('/branch/') ) {
    const s = await verifySession(req.cookies.get(BRANCH_COOKIE)?.value, 'branch');
    if (!s) return NextResponse.redirect(new URL('/branch', req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/impact', '/survey/:path*', '/admin/:path*', '/branch/:path+', '/region/:path+', '/api/v1/admin/:path*', '/api/v1/branch/:path*', '/api/v1/region/:path*'] };
