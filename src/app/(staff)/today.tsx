/** Screen 30 — Today, for salespeople and managers: own sales only, each one listed so they can check and fix it. No cost, no profit, no shop totals. */
import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DemoLink } from '@/components/navigation/PlaceholderScreen';
import { SaleRow } from '@/components/shop/SaleRow';
import { Button, Card, EmptyState, NairaText, StatusCard } from '@/components/ui';
import { countsToReview, keptSales, myCountsToday, openCountRequests, salesBetween, saleTotalOf } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { sum } from '@/domain';
import { useAccount } from '@/lib/account';
import { useSession } from '@/lib/session';
import { startOfDay } from '@/lib/time';

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function TodayScreen() {
  const { data, staffCountLists, startStaffCount } = useShop();
  const { personId, personName, setRole, demo, role, managesStock } = useSession();
  const { signOut } = useAccount();
  const now = useNow();
  const toReview = managesStock ? countsToReview(data).length : 0;

  const today = salesBetween(data, startOfDay(now))
    .filter((s) => s.staffId === personId)
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const mine = keptSales(today);
  const total = sum(mine.map(saleTotalOf));
  const pieces = sum(mine.flatMap((s) => s.lines.map((l) => l.qty)));

  // Stock count: a list in progress, or the owner asking for one. Never any figures from the records.
  const owner = data.shop.ownerName.split(' ')[0];
  const countList = staffCountLists[personId];
  const myCounts = myCountsToday(data, personId, now).map((m) => m.count);
  // Everything the owner has asked for today that I haven't counted since she asked.
  const requests = openCountRequests(data, now);
  const request = requests.at(-1);
  const requestLeft = [
    ...new Set(
      requests.flatMap((r) => r.itemIds.filter((id) => !myCounts.some((c) => c.itemId === id && c.at >= r.at))),
    ),
  ];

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

        <View className="gap-2">
          <View className="flex-row items-baseline justify-between">
            <Text accessibilityRole="header" className="font-display text-heading text-ink">
              What you sold today
            </Text>
            <Text className="font-body text-small text-ink-muted">
              {mine.length} {mine.length === 1 ? 'sale' : 'sales'}
            </Text>
          </View>
          {today.length === 0 ? (
            <EmptyState icon="sales" title="No sales yet today" message="Each sale you record shows here." />
          ) : (
            <>
              <Text className="font-body text-small text-ink-muted">Tap a sale to check it. You can fix a mistake until you send your end of day.</Text>
              <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
                {today.map((s, i) => (
                  <SaleRow key={s.id} data={data} sale={s} now={now} first={i === 0} showStaff={false} />
                ))}
              </View>
            </>
          )}
        </View>

        {countList ? (
          <StatusCard
            tone="amber"
            icon="clipboard"
            title={`Stock count: ${countList.itemIds.filter((id) => myCounts.some((c) => c.itemId === id && c.at >= countList.startedAt)).length} of ${countList.itemIds.length} counted`}
            message="Tap to carry on counting."
            onPress={() => router.push('/stock-check/staff')}
          />
        ) : request && requestLeft.length ? (
          <StatusCard
            tone="amber"
            icon="clipboard"
            title={`${owner} asked for a stock count: ${requestLeft.length} ${requestLeft.length === 1 ? 'item' : 'items'}`}
            message="Tap to start counting."
            onPress={() => {
              startStaffCount(personId, requestLeft, request.id);
              router.push('/stock-check/staff');
            }}
          />
        ) : null}

        {toReview ? (
          <StatusCard
            tone="amber"
            icon="clipboard"
            title={`Stock counts to check: ${toReview} ${toReview === 1 ? 'item' : 'items'}`}
            message="Tap to look and decide."
            onPress={() => router.push('/stock-check/review')}
          />
        ) : null}

        <Button label="Customers who owe" variant="secondary" icon="staff" onPress={() => router.push('/customers')} />
        <Button label="End of day" variant="secondary" icon="end-of-day" onPress={() => router.navigate('/end-of-day')} />
        {!countList ? (
          <Button label="Count stock" variant="link" icon="clipboard" onPress={() => router.push('/stock-check/choose')} />
        ) : null}

        <Button label="PIN and fingerprint" variant="link" icon="lock" onPress={() => router.push('/pin-lock')} />
        <Button label="Help" variant="link" icon="info" onPress={() => router.push('/help')} />

        {demo ? (
          <Card title="Demo shop">
            <Button label="Switch to owner view" variant="secondary" icon="home" onPress={() => setRole('owner')} />
            <Button
              label={role === 'manager' ? 'Switch to salesperson view' : 'Switch to manager view'}
              variant="secondary"
              icon="staff"
              onPress={() => setRole(role === 'manager' ? 'salesperson' : 'manager')}
            />
            <DemoLink />
          </Card>
        ) : (
          <View>
            <Button label="Sign out" variant="link" icon="arrow-left" onPress={signOut} />
            <Button label="Delete my account" variant="link" onPress={() => router.push('/delete-account')} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
