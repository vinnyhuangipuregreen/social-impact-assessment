import GEO from '@/data/tw-geo.json';

/** 臺灣 22 縣市與 368 鄉鎮市區（依行政區代碼排序），前後台共用 */
export interface GeoCity { city: string; districts: string[] }

export const TW_GEO: GeoCity[] = GEO as GeoCity[];
export const TW_CITIES: string[] = TW_GEO.map((g) => g.city);

const MAP = new Map(TW_GEO.map((g) => [g.city, g.districts]));

export function districtsOf(city: string): string[] {
  return MAP.get(city) ?? [];
}

export function isValidDistrict(city: string, district: string): boolean {
  return districtsOf(city).includes(district);
}
