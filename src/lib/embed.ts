import { headers } from 'next/headers';

/** 是否以嵌入模式（?embed=1）開啟：由 middleware 設定 x-sia-embed */
export function isEmbed(): boolean {
  return headers().get('x-sia-embed') === '1';
}
