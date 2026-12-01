/** Screen 30 — Salesperson Today: own sales only. No cost, no profit, no shop totals. */
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DemoLink } from '@/components/navigation/PlaceholderScreen';
import { Button, Card, NairaText } from '@/components/ui';
import { keptSales, salesBetween, saleTotalOf } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { sum } from '@/domain';
import { useSession } from '@/lib/session';
import { startOfDay } from '@/lib/time';

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function TodayScreen() {
  const { data } = useShop();
  const { personId, personName, setRole } = useSession();
  const now = useNow();

  const mine = keptSales(salesBetween(data, startOfDay(now))).filter((s) => s.staffId === personId);
  const total = sum(mine.map(saleTotalOf));
  const pieces = sum(mine.flatMap((s) => s.lines.map((l) => l.qty)));

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3">
        <View>
          <Text accessibilityRole="header" className="font-display text-title text-ink">
            Hi {personName}
          </Text>
          <Text className="font-body text-body text-ink-muted">
            {data.shop.name} · {WEEKDAY[now.getDay()]}
          </Text>
        </View>

        <View className="gap-1 rounded-card bg-green p-card" accessible accessibilityLabel={`Your sales today. ${pieces} items sold.`}>
          <Text className="font-body-semibold text-small text-white">Your sales today</Text>
          <NairaText amount={total} size="display" tone="white" />
          <Text className="font-body text-small text-white">{pieces} items sold</Text>
        </View>

        <Button label="Record sale" variant="amber" size="lg" icon="plus" onPress={() => router.push('/record-sale/find')} />
        <Text className="-mt-2 text-center font-body text-small text-ink-muted">One tap per item. Works without data.</Text>

        <Button label="End of day" variant="secondary" icon="end-of-day" onPress={() => router.navigate('/end-of-day')} />

        <Card title="Try the app shell">
          <Button label="Switch to owner view" variant="secondary" icon="home" onPress={() => setRole('owner')} />
          <DemoLink />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
