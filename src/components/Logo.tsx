'use client';
import { useState } from 'react';

/** SIA Logo：優先使用 /public/sia-mark.png（由 sia-logo.png 裁切），載入失敗時顯示內建 SVG */
export function LogoMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="SIA 社會影響力評估">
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

export function Logo({ size = 44, withText = true, light = false }: { size?: number; withText?: boolean; light?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="inline-flex items-center gap-3">
      {failed ? (
        <LogoMark size={size} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/sia-mark.png" alt="SIA 社會影響力評估" width={size} height={size} onError={() => setFailed(true)}
          className="object-contain" style={{ width: size, height: size }} />
      )}
      {withText && (
        <span className="leading-tight">
          <span className={`block text-[22px] font-black tracking-[0.12em] ${light ? 'text-white' : 'text-forest'}`}>SIA</span>
          <span className={`block text-[13px] font-bold tracking-[0.2em] ${light ? 'text-white/80' : 'text-ink-soft'}`}>社會影響力評估</span>
        </span>
      )}
    </span>
  );
}
