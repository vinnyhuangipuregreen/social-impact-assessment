import { cookies, headers } from 'next/headers';
import { ADMIN_COOKIE, BRANCH_COOKIE, REGION_COOKIE, verifySession } from './session';

export async function getAdminSession() {
  return verifySession(cookies().get(ADMIN_COOKIE)?.value, 'admin');
}

export async function getBranchSession() {
  return verifySession(cookies().get(BRANCH_COOKIE)?.value, 'branch');
}

export async function getRegionSession() {
  return verifySession(cookies().get(REGION_COOKIE)?.value, 'region');
}

/** 由請求標頭推得對外網址（產生問卷連結、QR Code 用） */
export function requestOrigin(): string {
  if (process.env.SIA_PUBLIC_URL) return process.env.SIA_PUBLIC_URL.replace(/\/$/, '');
  const h = headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function adminPasswordConfigured(): boolean {
  return !!process.env.ADMIN_PASSWORD;
}

export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || 'sia-admin-2026';
}
