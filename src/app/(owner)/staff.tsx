/** Screen 22 — Staff tab: handovers waiting for the owner, then each salesperson's month. Never ranked by sales. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomSheet, Button, EmptyState, Icon, StatusCard } from '@/components/ui';
import { handoverLine, handoversToCheck, handoverSummary, personName, staffMonthSummary } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { formatKobo } from '@/lib/naira';
import { relativeDay } from '@/lib/time';
import { colors } from '@/theme';

export default function StaffScreen() {
  const { data } = useShop();
  const now = useNow();
  const [explain, setExplain] = useState(false);

  const toCheck = handoversToCheck(data).map((h) => handoverSummary(data, h));
  const staff = data.people.filter((p) => p.role !== 'owner' && p.active);
  const past = data.people.filter((p) => p.role !== 'owner' && !p.active);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <View className="flex-row items-baseline justify-between">
          <Text accessibilityRole="header" className="font-display text-title text-ink">
            Staff
          </Text>
          <Text className="font-body text-small text-ink-muted">
            {staff.length} {staff.length === 1 ? 'person' : 'people'}
          </Text>
        </View>

        <Text accessibilityRole="header" className="font-label text-label text-ink-muted">
          Handovers to check
        </Text>
        {toCheck.length === 0 ? (
          <StatusCard tone="green" title="Nothing to check" message="New handovers show here when your staff send their end of day." />
        ) : (
          toCheck.map(({ handover: h, check }) => (
            <StatusCard
              key={h.id}
              tone={check.status === 'money-missing' ? 'red' : check.status === 'over' ? 'amber' : check.status === 'no-sales' ? 'grey' : 'green'}
              title={`${personName(data, h.staffId)} · ${relativeDay(h.at, now)}`}
              message={handoverLine(check)}
              onPress={() => router.push({ pathname: '/handover/[id]', params: { id: h.id } })}
            />
          ))
        )}
        <Pressable accessibilityRole="button" onPress={() => setExplain(true)} className="min-h-tap justify-center self-end">
          <Text className="font-label text-label text-green-ink">What does this mean?</Text>
        </Pressable>

        <Text accessibilityRole="header" className="font-label text-label text-ink-muted">
          Your staff
        </Text>
        {staff.length === 0 ? (
          <EmptyState icon="staff" title="No staff yet" message="Add the people who sell in your shop. Each one records their own sales." />
        ) : (
          <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
            {staff.map((p, i) => {
              const month = staffMonthSummary(data, p.id, now);
              // Two separate lines, so what she sold is never read as what is missing.
              const sold = month.sellingDays === 0 ? 'No sales yet this month' : `Sold ${formatKobo(month.total)} this month`;
              const money =
                month.sellingDays === 0
                  ? undefined
                  : month.daysWithMoneyMissing
                    ? `${formatKobo(month.moneyGap)} missing over ${month.daysWithMoneyMissing} ${month.daysWithMoneyMissing === 1 ? 'day' : 'days'}`
                    : 'Money matched every day';
              const line = money ? `${sold}. ${money}` : sold;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}, ${p.role === 'manager' ? 'Manager' : 'Salesperson'}. ${line}`}
                  onPress={() => router.push({ pathname: '/person/[id]', params: { id: p.id } })}
                  className={`min-h-tap flex-row items-center gap-3 px-card py-3 active:bg-paper-sunk ${i ? 'border-t border-paper-line' : ''}`}>
                  <View className="h-10 w-10 items-center justify-center rounded-full bg-amber-tint">
                    <Text className="font-label text-label text-amber-ink">{p.name[0]}</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="font-label text-label text-ink">
                      {p.name} · {p.role === 'manager' ? 'Manager' : 'Salesperson'}
                    </Text>
                    <Text className="font-body text-small text-ink-muted">{sold}</Text>
                    {money ? (
                      <Text className={`font-body text-small ${month.daysWithMoneyMissing ? 'text-amber-ink' : 'text-ink-muted'}`}>{money}</Text>
                    ) : null}
                  </View>
                  <Icon name="chevron-right" size={20} color={colors.ink.muted} />
                </Pressable>
              );
            })}
          </View>
        )}

        <Button label="Add staff" icon="plus" onPress={() => router.push('/edit-staff')} />

        {past.length ? (
          <>
            <Text accessibilityRole="header" className="font-label text-label text-ink-muted">
              Past staff
            </Text>
            <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
              {past.map((p, i) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}, deactivated`}
                  onPress={() => router.push({ pathname: '/edit-staff', params: { id: p.id } })}
                  className={`min-h-tap flex-row items-center gap-3 px-card py-3 active:bg-paper-sunk ${i ? 'border-t border-paper-line' : ''}`}>
                  <Icon name="user-x" size={20} color={colors.ink.muted} />
                  <Text className="flex-1 font-body text-body text-ink-muted">{p.name} · deactivated</Text>
                  <Icon name="chevron-right" size={20} color={colors.ink.muted} />
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>

      <BottomSheet visible={explain} onClose={() => setExplain(false)} title="What does this mean?">
        <Text className="font-body text-body text-ink-muted">
          At the end of the day each salesperson counts the cash and checks the transfers, then sends it to you. We compare
          that with the sales they recorded. If the money is less, it shows as missing.
        </Text>
        <StatusCard tone="green" title="This is not a sales target" message="Staff who sell nothing have nothing missing." />
        <Button label="Got it" onPress={() => setExplain(false)} />
      </BottomSheet>
    </SafeAreaView>
  );
}
