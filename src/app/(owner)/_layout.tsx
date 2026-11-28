import { Tabs } from 'expo-router/js-tabs';

import { createRouterTabBar } from '@/components/navigation/RouterTabBar';
import { OWNER_TABS } from '@/components/ui';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

// Home lives at the group's index route.
const ROUTE_TABS = OWNER_TABS.map((t) => (t.key === 'home' ? { ...t, key: 'index' } : t));
const TabBar = createRouterTabBar(ROUTE_TABS);

/** Owner tabs: Home, Stock, Sales, Staff, More. Staff only exists once staff mode is on (else 4 tabs). */
export default function OwnerLayout() {
  const { staffMode } = useSession();

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.paper.DEFAULT } }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="stock" options={{ title: 'Stock' }} />
      <Tabs.Screen name="sales" options={{ title: 'Sales' }} />
      <Tabs.Protected guard={staffMode}>
        <Tabs.Screen name="staff" options={{ title: 'Staff' }} />
      </Tabs.Protected>
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
