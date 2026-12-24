'use client';
import { useEffect } from 'react';

/**
 * 嵌入模式：把頁面高度通知外層網站（WordPress 嵌入碼會據此自動調整 iframe 高度，避免出現雙捲軸）。
 * 只送出高度數字，不含任何資料。
 */
export function EmbedResizer() {
  useEffect(() => {
    if (window.parent === window) return;
    let last = 0;
    const send = () => {
      const h = Math.ceil(document.documentElement.scrollHeight);
      if (h !== last) { last = h; window.parent.postMessage({ type: 'sia-embed-height', height: h }, '*'); }
    };
    const ro = new ResizeObserver(send);
    ro.observe(document.body);
    send();
    // 換頁（例如問卷下一題）時回到 iframe 頂端
    const top = () => window.parent.postMessage({ type: 'sia-embed-scroll-top' }, '*');
    window.addEventListener('sia-step', top);
    return () => { ro.disconnect(); window.removeEventListener('sia-step', top); };
  }, []);
  return null;
}
