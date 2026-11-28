import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { BottomTabBar, type TabItem } from '@/components/ui';

/**
 * Plugs Kasuwa's BottomTabBar into Expo Router's <Tabs tabBar={...}>.
 * Only routes listed in `tabs` are shown, so hidden or guarded routes never appear as tabs.
 */
export function createRouterTabBar(tabs: readonly TabItem[]) {
  const byName = new Map(tabs.map((t) => [t.key, t]));

  return function RouterTabBar({ state, navigateToTab }: BottomTabBarProps) {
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
