/**
 * Screen 24 — one salesperson's month: total sales, days with money missing, the money gap, and every day.
 * A handover is cash counted against sales — never a target. Days with no sales are neither good nor bad.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, EmptyState, Icon, NairaText, ScreenHeader, StatTile } from '@/components/ui';
import { staffMonthSummary, type StaffDay } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { formatKobo } from '@/lib/naira';
import { formatDay } from '@/lib/time';
import { colors } from '@/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function DayChip({ day }: { day: StaffDay }) {
  const chip = {
    'money-missing': { bg: 'bg-red-tint', text: 'text-red', icon: 'alert-circle', label: `Missing ${formatKobo(day.moneyMissing)}`, color: colors.red.DEFAULT },
    matches: { bg: 'bg-green-tint', text: 'text-green-ink', icon: 'check', label: 'Matched', color: colors.green.ink },
    over: { bg: 'bg-amber-tint', text: 'text-amber-ink', icon: 'alert-triangle', label: 'More than sales', color: colors.amber.ink },
    'no-sales': { bg: 'bg-grey-tint', text: 'text-ink-muted', icon: 'minus', label: 'No sales', color: colors.ink.muted },
    'not-sent': { bg: 'bg-amber-tint', text: 'text-amber-ink', icon: 'end-of-day', label: 'Not sent yet', color: colors.amber.ink },
  } as const;
  const c = chip[day.status];
  return (
    <View className={`flex-row items-center gap-1 rounded-full px-2 py-0.5 ${c.bg}`}>
      <Icon name={c.icon} size={12} color={c.color} />
      <Text className={`font-label text-caption ${c.text}`}>{c.label}</Text>
    </View>
  );
}

export default function PersonMonthScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useShop();
  const now = useNow();
  const person = data.people.find((p) => p.id === id);

  if (!person) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Staff" back />
        <EmptyState icon="staff" title="Person not found" />
      </SafeAreaView>
    );
  }

  const month = staffMonthSummary(data, person.id, now);
  const days = month.days.filter((d) => d.sales > 0 || d.handoverIds.length > 0);

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader
          title={`${person.name} · ${MONTHS[now.getMonth()]}`}
          back
          action={{ label: 'Edit', onPress: () => router.push({ pathname: '/edit-staff', params: { id: person.id } }) }}
        />

        <View className="gap-1 rounded-card bg-green p-card">
          <Text className="font-body-semibold text-small text-white">Total sales this month</Text>
          <NairaText amount={month.total} size="display" tone="white" />
          <Text className="font-body text-small text-white">
            {month.sellingDays} selling {month.sellingDays === 1 ? 'day' : 'days'}
          </Text>
        </View>

        <View className="flex-row gap-3">
          <StatTile size="sm" label="Days with money missing" value={String(month.daysWithMoneyMissing)} />
          <StatTile size="sm" label="Money gap" amount={month.moneyGap} />
        </View>

        <Text accessibilityRole="header" className="font-label text-label text-ink-muted">
          Days this month
        </Text>
        {days.length === 0 ? (
          <EmptyState icon="sales" title="No sales yet this month" message="That's fine. Days with no sales are not a problem." />
        ) : (
          <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
            {days.map((d, i) => {
              const target = d.handoverIds.at(-1);
              return (
                <Pressable
                  key={d.day.toISOString()}
                  accessibilityRole={target ? 'button' : undefined}
                  disabled={!target}
                  onPress={() => target && router.push({ pathname: '/handover/[id]', params: { id: target } })}
                  className={`min-h-tap flex-row items-center gap-3 px-card py-2.5 active:bg-paper-sunk ${i ? 'border-t border-paper-line' : ''}`}>
                  <Text className="w-24 font-body-semibold text-small text-ink">{formatDay(d.day)}</Text>
                  <View className="flex-1">
                    <NairaText amount={d.sales} size="label" />
                  </View>
                  <DayChip day={d} />
                </Pressable>
              );
            })}
          </View>
        )}

        <Card>
          <View className="flex-row items-center justify-between">
            <Text className="font-body text-body text-ink-muted">Discounts given this month</Text>
            <NairaText amount={month.discounts} size="label" />
          </View>
          <View className="flex-row items-center justify-between">
            <Text className="font-body text-body text-ink-muted">Sales fixed after recording</Text>
            <Text className="font-label text-label text-ink">{month.edited}</Text>
          </View>
        </Card>

        <Text className="text-center font-body text-small text-ink-muted">
          A handover is cash counted against sales. It is never a target.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
