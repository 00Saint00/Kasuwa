import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { BottomTabBar, useKeyboardOpen, type TabItem } from '@/components/ui';

/**
 * Plugs Ṣówóná's BottomTabBar into Expo Router's <Tabs tabBar={...}>.
 * Hidden while typing, so the keyboard doesn't push it up over what you are looking at.
 * Only routes listed in `tabs` are shown, so hidden or guarded routes never appear as tabs.
 */
export function createRouterTabBar(tabs: readonly TabItem[]) {
  const byName = new Map(tabs.map((t) => [t.key, t]));

  return function RouterTabBar({ state, navigateToTab }: BottomTabBarProps) {
    const typing = useKeyboardOpen();
    if (typing) return null;

    const visible = state.routes.filter((r) => byName.has(r.name));
    const active = state.routes[state.index];

    return (
      <BottomTabBar
        tabs={visible.map((r) => byName.get(r.name)!)}
        activeKey={active?.name ?? ''}
        onSelect={(name) => {
          const route = visible.find((r) => r.name === name);
          if (route && route.key !== active?.key) navigateToTab(route.key);
        }}
      />
    );
  };
}
