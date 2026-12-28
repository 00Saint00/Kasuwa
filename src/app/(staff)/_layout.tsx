import { Tabs } from 'expo-router/js-tabs';

import { createRouterTabBar } from '@/components/navigation/RouterTabBar';
import { STAFF_TABS } from '@/components/ui';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

const TabBar = createRouterTabBar(STAFF_TABS);

/** Salesperson: Today and End of day only. Managers also get Stock, and Money only if the owner allows it. */
export default function StaffLayout() {
  const { managesStock, seesMoney } = useSession();

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.paper.DEFAULT } }}>
      <Tabs.Screen name="today" options={{ title: 'Today' }} />
      <Tabs.Protected guard={managesStock}>
        <Tabs.Screen name="shelf" options={{ title: 'Stock' }} />
      </Tabs.Protected>
      <Tabs.Protected guard={seesMoney}>
        <Tabs.Screen name="money" options={{ title: 'Money' }} />
      </Tabs.Protected>
      <Tabs.Screen name="end-of-day" options={{ title: 'End of day' }} />
    </Tabs>
  );
}
