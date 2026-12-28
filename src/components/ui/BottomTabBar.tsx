import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme';

import { Icon, type IconName } from './Icon';

export type TabItem<K extends string = string> = { key: K; label: string; icon: IconName };

/** Owner with staff: 5 tabs. */
export const OWNER_TABS = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'stock', label: 'Stock', icon: 'stock' },
  { key: 'sales', label: 'Sales', icon: 'sales' },
  { key: 'staff', label: 'Staff', icon: 'staff' },
  { key: 'more', label: 'More', icon: 'more' },
] as const satisfies readonly TabItem[];

/** Owner-only mode (no staff yet): Staff tab hidden, 4 tabs. */
export const OWNER_ONLY_TABS = OWNER_TABS.filter((t) => t.key !== 'staff');

/** Salesperson: Today and End of day. Managers also get Stock, and Money if the owner allows it. */
export const STAFF_TABS = [
  { key: 'today', label: 'Today', icon: 'today' },
  { key: 'shelf', label: 'Stock', icon: 'stock' },
  { key: 'money', label: 'Money', icon: 'chart' },
  { key: 'end-of-day', label: 'End of day', icon: 'end-of-day' },
] as const satisfies readonly TabItem[];

type Props<K extends string> = {
  tabs: readonly TabItem<K>[];
  activeKey: K;
  onSelect: (key: K) => void;
};

/**
 * The bottom tab bar. Presentational on purpose: when real navigation lands it is passed to Expo Router's
 * <Tabs tabBar={...}> through a thin adapter, so the look stays here.
 */
export function BottomTabBar<K extends string>({ tabs, activeKey, onSelect }: Props<K>) {
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      className="border-t border-paper-line bg-paper-card px-2 pt-2"
      style={{ paddingBottom: Math.max(insets.bottom, 8) }}>
      <View className="flex-row gap-1">
        {tabs.map((tab, i) => {
          const active = tab.key === activeKey;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${tab.label}, tab ${i + 1} of ${tabs.length}`}
              onPress={() => onSelect(tab.key)}
              className={`min-h-14 flex-1 items-center justify-center gap-0.5 rounded-full px-1 py-1.5 ${
                active ? 'bg-green-tint' : 'active:bg-paper-sunk'
              }`}>
              <Icon name={tab.icon} size={24} color={active ? colors.green.ink : colors.ink.muted} />
              <Text
                className={`font-label text-caption ${active ? 'text-green-ink' : 'text-ink-muted'}`}
                numberOfLines={1}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
