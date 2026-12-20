import raw from '@/data/organization.json';
import type { OrgRow } from './org-shared';

export * from './org-shared';

export const ORG_ROWS = raw as OrgRow[];

/** 依 CSV 首次出現順序產生督導區清單與穩定代碼（R01、R02…） */
export function orgRegions(rows: OrgRow[] = ORG_ROWS): { code: string; name: string }[] {
  const seen: string[] = [];
  for (const r of rows) if (r.region && !seen.includes(r.region)) seen.push(r.region);
  return seen.map((name, i) => ({ code: `R${String(i + 1).padStart(2, '0')}`, name }));
}

