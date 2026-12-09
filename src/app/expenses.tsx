/**
 * Screens 20 / 20b — Shop expenses: the total, each category, and every entry. Opens on the same period Home was
 * showing (today, this week…), so the figure matches the tile that was tapped.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, NairaText, PeriodTabs, ScreenHeader } from '@/components/ui';
import { useNow, useShop } from '@/data/store';
import { EXPENSE_CATEGORIES } from '@/data/types';
import { sum } from '@/domain';
import { formatDate, periodStart, PERIOD_OPTIONS, type Period } from '@/lib/time';

const PERIOD_WORDS: Record<Period, string> = { today: 'Today', week: 'This week', month: 'This month', quarter: 'This quarter' };
const isPeriod = (p: unknown): p is Period => p === 'today' || p === 'week' || p === 'month' || p === 'quarter';
const label = (c: string) => EXPENSE_CATEGORIES.find((x) => x.value === c)?.label ?? 'Other';

export default function ExpensesScreen() {
  const params = useLocalSearchParams<{ period?: string }>();
  const [period, setPeriod] = useState<Period>(isPeriod(params.period) ? params.period : 'month');
  const { data } = useShop();
  const now = useNow();
  const month = data.expenses
    .filter((e) => e.at >= periodStart(period, now) && e.at <= now)
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const total = sum(month.map((e) => e.amount));

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Shop expenses" back />
        <PeriodTabs label="Show expenses for" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />

        {month.length === 0 ? (
          <EmptyState
            icon="receipt"
            title={`No shop expenses ${PERIOD_WORDS[period].toLowerCase()}`}
            message="Transport, light, rent: add them as they happen so your profit stays true."
          />
        ) : (
          <>
            <Card>
              <Text className="font-body text-small text-ink-muted">{PERIOD_WORDS[period]}</Text>
              <View className="flex-row items-baseline justify-between">
                <NairaText amount={total} size="title" />
                <Text className="font-body text-small text-ink-muted">
                  {month.length} {month.length === 1 ? 'entry' : 'entries'}
                </Text>
              </View>
            </Card>

            <Card title="By category">
              {EXPENSE_CATEGORIES.map((c) => {
                const these = month.filter((e) => e.category === c.value);
                return (
                  <View key={c.value} className="min-h-8 flex-row items-center gap-3">
                    <Text className="flex-1 font-body-semibold text-body text-ink">{c.label}</Text>
                    <Text className="font-body text-small text-ink-muted">
                      {these.length} {these.length === 1 ? 'entry' : 'entries'}
                    </Text>
                    <NairaText amount={sum(these.map((e) => e.amount))} size="label" />
                  </View>
                );
              })}
            </Card>

            <Card title="Every entry">
              {month.map((e) => (
                <View key={e.id} className="min-h-8 flex-row items-center gap-3">
                  <Text className="w-14 font-body text-small text-ink-muted">{formatDate(e.at)}</Text>
                  <View className="flex-1">
                    <Text className="font-body-semibold text-body text-ink">{label(e.category)}</Text>
                    {e.note ? <Text className="font-body text-small text-ink-muted">{e.note}</Text> : null}
                  </View>
                  <NairaText amount={e.amount} size="label" />
                </View>
              ))}
            </Card>
          </>
        )}

        <Button label="Add expense" icon="plus" onPress={() => router.push('/add-expense')} />
      </ScrollView>
    </SafeAreaView>
  );
}
