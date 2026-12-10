/** Sales staff fixed or cancelled themselves today, for the owner: who, what, when. Tap one to see the before and after. */
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SaleRow } from '@/components/shop/SaleRow';
import { EmptyState, ScreenHeader, StatusCard } from '@/components/ui';
import { personName, staffSaleChanges } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { useSession } from '@/lib/session';
import { formatTime, periodStart } from '@/lib/time';

export default function SaleChangesScreen() {
  const { data } = useShop();
  const now = useNow();
  const owner = useSession().role === 'owner';
  const changes = staffSaleChanges(data, periodStart('today', now));

  if (!owner) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Changed sales" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner can see this" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Changed sales" back />
        <Text className="font-body text-body text-ink-muted">Sales your staff fixed or cancelled today. Tap one to see what it was before.</Text>
        {changes.length === 0 ? (
          <EmptyState icon="check-circle" title="No changes today" message="When staff fix or cancel a sale, it shows here." />
        ) : (
          changes.map((c) => (
            <View key={c.sale.id} className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
              <Text className="px-card pt-3 font-label text-label text-amber-ink">
                {c.kind === 'fixed' ? 'Fixed' : 'Cancelled'} by {personName(data, c.byId)} · {formatTime(c.at)}
              </Text>
              <SaleRow data={data} sale={c.sale} now={now} first showStaff={false} />
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
