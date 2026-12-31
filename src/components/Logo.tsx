'use client';

/** 舊版 SIA 圖示（SVG，保留備用） */
export function LogoMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="永續影響力評估">
      <ellipse cx="54" cy="78" rx="48" ry="17" fill="none" stroke="#C9A23F" strokeWidth="7" />
      <ellipse cx="54" cy="76" rx="32" ry="10.5" fill="none" stroke="#65B307" strokeWidth="6" />
      <ellipse cx="54" cy="74" rx="15" ry="5" fill="none" stroke="#0B5D27" strokeWidth="5" />
      <path d="M54 72 C52 56 50 46 46 40" stroke="#65B307" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M47 42 C30 44 18 32 16 14 C34 14 46 24 47 42 Z" fill="#65B307" />
      <path d="M50 44 C52 26 64 16 82 16 C78 34 66 44 50 44 Z" fill="#74C10B" />
      <path d="M54 72 C62 56 80 48 108 50 C100 70 86 86 70 94" stroke="#0B5D27" strokeWidth="6" fill="none" strokeLinecap="round" />
      <rect x="80" y="30" width="9" height="12" rx="2" fill="#8DC63F" />
      <rect x="92" y="22" width="9" height="20" rx="2" fill="#65B307" />
      <rect x="104" y="12" width="9" height="30" rx="2" fill="#1F8A0E" />
    </svg>
  );
}

/** 深色底用：白色圓角小框＋橫式 Logo（頁尾、後台手機頂部） */
export function Logo({ size = 44, light = false }: { size?: number; withText?: boolean; light?: boolean }) {
  return light
    ? <span className="inline-flex rounded-xl bg-white px-2.5 py-1.5"><WideLogo className="w-auto" style={{ height: size }} /></span>
    : <WideLogo className="w-auto" style={{ height: size }} />;
}

/** 永續影響力評估（綠色公益基金會）橫式 Logo：前台頂部、後台側欄使用 */
export function WideLogo({ className = 'h-12', style }: { className?: string; style?: React.CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/sia-logo-wide.webp" alt="綠色公益基金會 永續影響力評估 Sustainability Impact Assessment" width={787} height={240}
      className={`block w-auto max-w-full object-contain ${className}`} style={style} />
  );
}
