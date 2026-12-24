// 允許嵌入 SIA 頁面（影響力儀表板、問卷）的網站；多個以空白或逗號分隔，可用環境變數 EMBED_ORIGINS 覆寫
const EMBED_ORIGINS = (process.env.EMBED_ORIGINS || 'https://sia.ipuregreen.org')
  .split(/[\s,]+/).filter((o) => /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o)).join(' ');
const baseHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: { serverComponentsExternalPackages: ['@libsql/client', 'exceljs'] },
  async headers() {
    const embeddable = [...baseHeaders, { key: 'Content-Security-Policy', value: `frame-ancestors 'self' ${EMBED_ORIGINS}` }];
    return [
      // 其他頁面（後台、分會專區、API…）一律禁止被其他網站嵌入
      { source: '/((?!impact$|impact/|survey/).*)', headers: [...baseHeaders, { key: 'X-Frame-Options', value: 'SAMEORIGIN' }] },
      { source: '/impact', headers: embeddable },
      { source: '/survey/:path*', headers: embeddable },
    ];
  },
};
export default nextConfig;
