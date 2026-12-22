'use client';
import { useEffect } from 'react';

/** 為 .rtable 的每個儲存格加上欄位名稱（data-label），手機版表格轉卡片時顯示 */
function label(root: ParentNode) {
  root.querySelectorAll<HTMLTableElement>('table.rtable').forEach((t) => {
    const heads = Array.from(t.querySelectorAll('thead th')).map((th) => th.textContent?.trim() ?? '');
    t.querySelectorAll<HTMLTableRowElement>('tbody tr').forEach((tr) => {
      let col = 0;
      Array.from(tr.cells).forEach((td) => {
        if (td.colSpan > 1) { col += td.colSpan; return; }
        const l = heads[col] ?? '';
        if (td.getAttribute('data-label') !== l) td.setAttribute('data-label', l);
        col += 1;
      });
    });
  });
}

export function ResponsiveTables() {
  useEffect(() => {
    label(document);
    let raf = 0;
    const mo = new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => label(document)); });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); cancelAnimationFrame(raf); };
  }, []);
  return null;
}
