'use client';
import { setActiveLifecycle, type Lifecycle } from '@/lib/lifecycle';

/** 將伺服器讀到的四階段週期設定注入瀏覽器端，讓所有元件顯示一致的天數與名稱 */
export function LifecycleProvider({ value, children }: { value: Lifecycle; children: React.ReactNode }) {
  setActiveLifecycle(value); // 於子元件渲染前同步設定
  return <>{children}</>;
}
