import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, BRANCH_COOKIE, verifySession } from '@/lib/session';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith('/api/v1/admin')) {
    const s = await verifySession(req.cookies.get(ADMIN_COOKIE)?.value, 'admin');
    if (!s) return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: '請先登入管理後台' } }, { status: 401 });
  }
  if (pathname.startsWith('/api/v1/branch')) {
    const s = await verifySession(req.cookies.get(BRANCH_COOKIE)?.value, 'branch');
    if (!s) return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: '請先以分會代碼登入' } }, { status: 401 });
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

export const config = { matcher: ['/admin/:path*', '/branch/:path+', '/api/v1/admin/:path*', '/api/v1/branch/:path*'] };
