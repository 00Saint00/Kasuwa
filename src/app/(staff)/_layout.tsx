import { Tabs } from 'expo-router/js-tabs';

import { createRouterTabBar } from '@/components/navigation/RouterTabBar';
import { STAFF_TABS } from '@/components/ui';
import { colors } from '@/theme';

const TabBar = createRouterTabBar(STAFF_TABS);

/** Salesperson tabs: Today and End of day only. No owner figures anywhere under this group. */
export default function StaffLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.paper.DEFAULT } }}>
      <Tabs.Screen name="today" options={{ title: 'Today' }} />
      <Tabs.Screen name="end-of-day" options={{ title: 'End of day' }} />
    </Tabs>
  );
}
