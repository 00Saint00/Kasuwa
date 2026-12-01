/** Screen 17 — Sales log: period, total and count, every sale with time, items, payment and who sold. */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ChipGroup, EmptyState, Icon, NairaText, PeriodTabs } from '@/components/ui';
import {
  hasPriceChange,
  keptSales,
  paymentText,
  personName,
  saleItemsText,
  salesBetween,
  saleTotalOf,
} from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { sum } from '@/domain';
import { formatDate, formatTime, periodStart, relativeDay, type Period } from '@/lib/time';
import { colors } from '@/theme';

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
] as const;

const SHOW = [
  { value: 'all', label: 'All sales' },
  { value: 'price-changed', label: 'Price changed', icon: 'tag' },
] as const;

export default function SalesScreen() {
  const { data } = useShop();
  const now = useNow();
  const [period, setPeriod] = useState<Exclude<Period, 'quarter'>>('today');
  const [show, setShow] = useState<'all' | 'price-changed'>('all');

  const inPeriod = useMemo(() => salesBetween(data, periodStart(period, now)), [data, period, now]);
  const listed = inPeriod
    .filter((s) => show === 'all' || hasPriceChange(s))
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const kept = keptSales(inPeriod);
  const total = sum(kept.map(saleTotalOf));

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <View className="flex-row items-baseline justify-between">
          <Text accessibilityRole="header" className="font-display text-title text-ink">
            Sales
          </Text>
          <Text className="font-body-semibold text-small text-ink-muted">Today, {formatDate(now)}</Text>
        </View>

        <PeriodTabs label="Show sales for" options={PERIODS} value={period} onChange={setPeriod} />
        <ChipGroup label="Which sales" options={SHOW} value={show} onChange={setShow} />

        <View className="flex-row items-baseline justify-between">
          <NairaText amount={total} size="title" />
          <Text className="font-body text-small text-ink-muted">
            {kept.length} {kept.length === 1 ? 'sale' : 'sales'}
          </Text>
        </View>

        {listed.length === 0 ? (
          <EmptyState
            icon="sales"
            title={show === 'price-changed' ? 'No price changes' : 'No sales yet'}
            message={show === 'price-changed' ? 'Every sale in this period was at your prices.' : 'Tap Record sale after each customer. Every sale is saved, even without data.'}
          />
        ) : (
          <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
            {listed.slice(0, 80).map((s, i) => (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityLabel={`${formatTime(s.at)}, ${saleItemsText(data, s)}, ${paymentText(s)}, ${personName(data, s.staffId)}${s.voided ? ', voided' : ''}`}
                onPress={() => router.push({ pathname: '/sale/[id]', params: { id: s.id } })}
                className={`min-h-tap flex-row gap-3 px-card py-3 active:bg-paper-sunk ${i ? 'border-t border-paper-line' : ''}`}>
                <View className="w-14">
                  <Text className="font-label text-label text-ink">{formatTime(s.at)}</Text>
                  {period !== 'today' ? <Text className="font-body text-caption text-ink-muted">{relativeDay(s.at, now)}</Text> : null}
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className={`font-body-semibold text-body ${s.voided ? 'text-ink-muted line-through' : 'text-ink'}`} numberOfLines={2}>
                    {saleItemsText(data, s)}
                  </Text>
                  <Text className="font-body text-small text-ink-muted">
                    {paymentText(s)} · {personName(data, s.staffId)}
                    {s.voided ? ' · Voided' : ''}
                  </Text>
                  {hasPriceChange(s) ? (
                    <View className="flex-row items-center gap-1 self-start rounded-full bg-amber-tint px-2 py-0.5">
                      <Icon name="tag" size={12} color={colors.amber.ink} />
                      <Text className="font-label text-caption text-amber-ink">Price changed</Text>
                    </View>
                  ) : null}
                </View>
                <NairaText amount={saleTotalOf(s)} size="label" tone={s.voided ? 'muted' : 'ink'} />
              </Pressable>
            ))}
          </View>
        )}

        <Button label="Record sale" icon="plus" onPress={() => router.push('/record-sale/find')} />
      </ScrollView>
    </SafeAreaView>
  );
}
