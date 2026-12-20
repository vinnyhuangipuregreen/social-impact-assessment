import { createHmac, randomInt, scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { normalizePhone } from './util';

const DEV_PEPPER = 'sia-dev-pepper-change-me';

export function phonePepper(): string {
  return process.env.PHONE_HASH_SECRET || DEV_PEPPER;
}

/**
 * 手機號碼雜湊：HMAC-SHA256(pepper, 正規化手機)。
 * 手機號碼空間僅 1 億組，單純 SHA-256 可被彩虹表反推；加入伺服器端秘密金鑰（pepper）才能真正保護個資。
 */
export function hashPhone(raw: string): string {
  const p = normalizePhone(raw);
  if (!p) throw new Error('INVALID_PHONE');
  return createHmac('sha256', phonePepper()).update(`tw:${p}`).digest('hex');
}

export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(pin, salt, 32);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [algo, saltHex, keyHex] = stored.split('$');
  if (algo !== 'scrypt' || !saltHex || !keyHex) return false;
  const key = scryptSync(pin, Buffer.from(saltHex, 'hex'), 32);
  const expected = Buffer.from(keyHex, 'hex');
  return expected.length === key.length && timingSafeEqual(expected, key);
}

export function newPin(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
