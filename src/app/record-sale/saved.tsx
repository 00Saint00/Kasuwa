/** Screen 16b — Sale saved. On the phone straight away; it syncs when there's data. */
import { router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Icon, NairaText } from '@/components/ui';
import { customerName, paymentText, saleTotalOf } from '@/data/selectors';
import { payLaterAmount } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useShop } from '@/data/store';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

export default function SaleSavedScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useShop();
  const { role } = useSession();
  const sale = data.sales.find((s) => s.id === id);

  return (
    <SafeAreaView className="flex-1 bg-paper px-gutter">
      <View className="flex-1 items-center justify-center gap-3" accessibilityLiveRegion="polite">
        <View className="h-24 w-24 items-center justify-center rounded-full bg-green-tint">
          <Icon name="check-circle" size={48} color={colors.green.ink} />
        </View>
        <Text accessibilityRole="header" className="font-display text-title text-ink">
          Sale saved
        </Text>
        {sale ? (
          <View className="flex-row items-center gap-2">
            <NairaText amount={saleTotalOf(sale)} size="heading" tone="green" />
            <Text className="font-display text-heading text-green-ink">· {paymentText(sale)}</Text>
          </View>
        ) : null}
        {sale?.customerId ? (
          <Text className="text-center font-label text-label text-amber-ink">
            {customerName(data, sale.customerId)} owes {formatKobo(payLaterAmount(sale.payments))}. Not in your end of day.
          </Text>
        ) : null}
        <Text className="text-center font-body text-body text-ink-muted">
          Saved on this phone. It will sync when you have data.
        </Text>
      </View>
      <View className="gap-2 pb-4">
        <Button label="Record another sale" icon="plus" onPress={() => router.replace('/record-sale/find')} />
        <Button label="Back to home" variant="link" onPress={() => router.dismissTo(role === 'owner' ? '/' : '/today')} />
      </View>
    </SafeAreaView>
  );
}
