/**
 * Who owes you — Pay later customers. Owner: the total owed, who still owes (longest first) and who has paid off.
 * Salesperson: only who still owes, so they can take a payment. No shop totals for staff.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, EmptyState, Icon, NairaText, PeriodTabs, ScreenHeader, SearchField } from '@/components/ui';
import { whoOwes, type CustomerRow } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { daysOwing, matchNames } from '@/domain';
import { useSession } from '@/lib/session';
import { formatDate } from '@/lib/time';
import { colors } from '@/theme';

const TABS = [
  { value: 'owing', label: 'Still owe' },
  { value: 'paid', label: 'Paid off' },
] as const;

function owingFor(days: number) {
  if (days === 0) return 'since today';
  if (days === 1) return 'since yesterday';
  return `for ${days} days`;
}

function CustomerLine({ row, now, first }: { row: CustomerRow; now: Date; first: boolean }) {
  const days = row.owedSince ? daysOwing(row.owedSince, now) : 0;
  // Two weeks or more is worth a closer look: amber, with words, never colour alone.
  const long = row.owed > 0 && days >= 14;
  const sub =
    row.owed > 0
      ? days <= 1
        ? `Owes ${owingFor(days)}`
        : `Owes ${owingFor(days)} · since ${formatDate(row.owedSince!)}`
      : `Paid in full on ${formatDate(row.paidInFullOn!)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${row.customer.name}. ${sub}`}
      onPress={() => router.push({ pathname: '/customer/[id]', params: { id: row.customer.id } })}
      className={`min-h-tap flex-row items-center gap-3 px-card py-3 active:bg-paper-sunk ${first ? '' : 'border-t border-paper-line'}`}>
      <View className="h-9 w-9 items-center justify-center rounded-full bg-amber-tint">
        <Text className="font-label text-label text-amber-ink">{row.customer.name[0]}</Text>
      </View>
      <View className="flex-1">
        <Text className="font-label text-label text-ink">{row.customer.name}</Text>
        <View className="flex-row items-center gap-1">
          {long ? <Icon name="alert-triangle" size={14} color={colors.amber.ink} /> : null}
          <Text className={`font-body text-small ${long ? 'text-amber-ink' : 'text-ink-muted'}`}>{sub}</Text>
        </View>
      </View>
      {row.owed > 0 ? <NairaText amount={row.owed} size="label" /> : <Icon name="check-circle" size={20} color={colors.green.ink} />}
      <Icon name="chevron-right" size={18} color={colors.ink.muted} />
    </Pressable>
  );
}

export default function CustomersScreen() {
  const { data } = useShop();
  const { role } = useSession();
  const now = useNow();
  const [tab, setTab] = useState<'owing' | 'paid'>('owing');
  const [query, setQuery] = useState('');
  const byOwner = role === 'owner';

  const { owing, paidOff, total } = whoOwes(data);
  const list = tab === 'owing' || !byOwner ? owing : paidOff;
  const shown = query.trim() ? matchNames(query, list, (r) => r.customer.name, 50) : list;

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Who owes you" back />

        {byOwner ? (
          <Card>
            <Text className="font-body text-small text-ink-muted">Customers owe you</Text>
            <View className="flex-row items-baseline justify-between">
              <NairaText amount={total} size="title" />
              <Text className="font-body text-small text-ink-muted">
                {owing.length} {owing.length === 1 ? 'customer' : 'customers'}
              </Text>
            </View>
            <Text className="font-body text-small text-ink-muted">Already counted in money made on the day of each sale.</Text>
          </Card>
        ) : (
          <Text className="font-body text-body text-ink-muted">Tap a customer when they bring money for an earlier Pay later sale.</Text>
        )}

        {byOwner ? <PeriodTabs label="Show" options={TABS} value={tab} onChange={setTab} /> : null}
        {list.length > 5 ? <SearchField value={query} onChangeText={setQuery} placeholder="Search customers" label="Search customers" /> : null}

        {shown.length === 0 ? (
          tab === 'owing' || !byOwner ? (
            <EmptyState icon="check-circle" title="Nobody owes you" message="Pay later sales show here until the customer has paid." />
          ) : (
            <EmptyState icon="staff" title="Nobody has paid off yet" message="Customers move here once they have paid everything." />
          )
        ) : (
          <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
            {shown.map((row, i) => (
              <CustomerLine key={row.customer.id} row={row} now={now} first={i === 0} />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
