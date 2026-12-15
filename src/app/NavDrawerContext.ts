import { createContext, useContext } from 'react';

/** 移动端「全部入口」抽屉：由 AppShell 提供，页面（如「我的」）可召唤。 */
export const NavDrawerContext = createContext<() => void>(() => {});

export function useOpenNavDrawer() {
  return useContext(NavDrawerContext);
}
