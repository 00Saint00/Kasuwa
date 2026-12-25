/** Screen 6 — Home (owner). Every figure comes from the tested rules in src/domain. */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Icon, PeriodTabs, StatTile, StatusCard } from '@/components/ui';
import { type StaffSaleChange, countsToReview, handoverLine, handoversToCheck, handoverSummary, homeFigures, itemTitle, newAlertCount, levelOf, payLaterToday, personName, saleTotalOf, staffSaleChanges, topSellers, saleRequests, whoOwes } from '@/data/selectors';
import { payLaterAmount, sum } from '@/domain';
import { useNow, useShop } from '@/data/store';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { greeting, periodStart, PERIOD_OPTIONS, relativeDay, type Period } from '@/lib/time';
import { colors } from '@/theme';

const PERIOD_WORDS: Record<Period, string> = { today: 'today', week: 'this week', month: 'this month', quarter: 'this quarter' };

export default function HomeScreen() {
  const { data, markAlertsSeen } = useShop();
  const { staffMode, personName: me } = useSession();
  const now = useNow();
  const [period, setPeriod] = useState<Period>('today');

  const figures = useMemo(() => homeFigures(data, period, now), [data, period, now]);
  const top = useMemo(() => topSellers(data, periodStart('week', now), 3), [data, now]);
  const low = data.items.filter((i) => levelOf(i) !== 'ok');
  const asked = saleRequests(data);
  // Changes the owner has already seen (via Seen or the notifications list) drop off Home.
  const staffChanged = staffSaleChanges(data, periodStart('today', now)).filter((c) => !data.alertsSeenAt || c.at > data.alertsSeenAt);
  const newAlerts = staffMode ? newAlertCount(data, now) : 0;
  const handovers = staffMode ? handoversToCheck(data).map((h) => handoverSummary(data, h)) : [];
  const owes = useMemo(() => whoOwes(data), [data]);
  const laterToday = payLaterToday(data, now);
  const toReview = useMemo(() => countsToReview(data), [data]);
  const reviewProblems = toReview.filter((x) => x.review.kind !== 'matches').length;

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3">
        <View className="flex-row items-center gap-3">
          <View className="flex-1">
            <Text className="font-body-semibold text-small text-ink-muted">
              {greeting(now)}, {me}
            </Text>
            <Text accessibilityRole="header" className="font-display text-title text-ink">
              {data.shop.name}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={newAlerts ? `Notifications, ${newAlerts} new` : 'Notifications'}
            onPress={() => router.push('/notifications')}
            className="h-tap w-tap items-center justify-center rounded-sm border border-paper-line bg-paper-card active:bg-paper-sunk">
            <Icon name="bell" size={22} color={colors.ink.DEFAULT} />
            {newAlerts ? (
              <View className="absolute -right-1 -top-1 min-w-5 items-center rounded-full bg-red px-1">
                <Text className="font-label text-small text-white">{newAlerts > 9 ? '9+' : newAlerts}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <PeriodTabs label="Show figures for" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />

        <View className="gap-3">
          <View className="flex-row gap-3">
            <StatTile label="Money made" amount={figures.moneyMade} highlight hint={`${figures.salesCount} sales ${PERIOD_WORDS[period]}`} />
            <StatTile
              label="Profit"
              amount={figures.profit}
              hint={figures.stockMissing ? 'After buying price, expenses and stock missing' : 'After buying price and expenses'}
            />
          </View>
          <View className="flex-row gap-3">
            <StatTile
              size="sm"
              label="Shop expenses"
              amount={figures.shopExpenses}
              hint={PERIOD_WORDS[period].replace(/^./, (c) => c.toUpperCase())}
              onPress={() => router.push({ pathname: '/expenses', params: { period } })}
            />
            <StatTile size="sm" label="Money spent on stock" amount={figures.moneySpent} />
          </View>
          <View className="flex-row gap-3">
            <StatTile size="sm" label="Stock on shelf is worth" amount={figures.stockWorth} hint="If you sell it all at your prices" />
            {figures.stockMissing ? (
              <StatTile size="sm" label="Stock missing" amount={figures.stockMissing} hint="From stock counts you accepted" />
            ) : null}
          </View>
        </View>

        <View className="gap-2">
          {staffChanged.length ? (
            <StatusCard
              tone="amber"
              icon="edit"
              title={`Staff changed ${staffChanged.length} ${staffChanged.length === 1 ? 'sale' : 'sales'} today`}
              message={`${changesByPerson(data, staffChanged)}. Tap to see what changed.`}
              onPress={() =>
                staffChanged.length === 1
                  ? router.push({ pathname: '/sale/[id]', params: { id: staffChanged[0].sale.id } })
                  : router.push('/sale-changes')
              }
            />
          ) : null}
          {staffChanged.length ? (
            <Button label="Seen, clear this" variant="link" icon="check" fullWidth={false} onPress={markAlertsSeen} />
          ) : null}
          {asked.map((s) => (
            <StatusCard
              key={s.id}
              tone={s.voidRequest ? 'red' : 'amber'}
              icon={s.voidRequest ? 'minus-circle' : 'edit'}
              title={`${personName(data, (s.voidRequest ?? s.changeRequest)!.byId)} asked you to ${s.voidRequest ? 'cancel' : 'change'} a ${formatKobo(saleTotalOf(s))} sale`}
              message="Tap to look and decide."
              onPress={() => router.push({ pathname: '/sale/[id]', params: { id: s.id } })}
            />
          ))}
          {toReview.length ? (
            <StatusCard
              tone={reviewProblems ? 'amber' : 'green'}
              icon="clipboard"
              title={`Stock counts to check: ${toReview.length} ${toReview.length === 1 ? 'item' : 'items'}`}
              message={reviewProblems ? `${reviewProblems} ${reviewProblems === 1 ? "doesn't" : "don't"} match. Your stock changes only when you accept.` : 'All match your records. Tap to accept.'}
              onPress={() => router.push('/stock-check/review')}
            />
          ) : null}
          {low.length ? (
            <StatusCard
              tone="amber"
              title={`${low.length} ${low.length === 1 ? 'item' : 'items'} running low or out`}
              message={low.slice(0, 2).map((i) => itemTitle(data, i)).join(', ') + (low.length > 2 ? ` and ${low.length - 2} more` : '')}
              onPress={() => router.navigate({ pathname: '/stock', params: { filter: 'low' } })}
            />
          ) : data.items.length === 0 ? (
            <StatusCard
              tone="grey"
              icon="stock"
              title="No products yet"
              message="Add your first products so Kasuwa can count your stock and sales."
              onPress={() => router.push('/add-stock/new')}
            />
          ) : (
            <StatusCard tone="green" title="Nothing is running low" message="Every product has more left than the number you asked to be warned at." />
          )}
          {owes.owing.length ? (
            <StatusCard
              tone="grey"
              icon="info"
              title={`Customers owe you ${formatKobo(owes.total)}`}
              message={
                (laterToday.length
                  ? `${laterToday.length} Pay later ${laterToday.length === 1 ? 'sale' : 'sales'} today (${formatKobo(sum(laterToday.map((s) => payLaterAmount(s.payments))))}). `
                  : '') + `${owes.owing.length} ${owes.owing.length === 1 ? 'customer' : 'customers'}. Tap to see who.`
              }
              onPress={() => router.push('/customers')}
            />
          ) : null}
          {handovers.map(({ handover: h, check }) => (
            <StatusCard
              key={h.id}
              tone={check.status === 'money-missing' ? 'red' : check.status === 'over' ? 'amber' : check.status === 'no-sales' ? 'grey' : 'green'}
              title={`${personName(data, h.staffId)}: ${handoverLine(check).toLowerCase().replace(/^money matched/, 'money matched')} ${dayWords(relativeDay(h.at, now))}`}
              message={h.decision === 'flagged' ? 'You flagged this. Tap to check.' : 'Tap to check and accept.'}
              onPress={() => router.push({ pathname: '/handover/[id]', params: { id: h.id } })}
            />
          ))}
        </View>

        <Card title="Top sellers this week" aside="By pieces sold">
          {top.length === 0 ? (
            <Text className="font-body text-body text-ink-muted">No sales yet this week.</Text>
          ) : (
            top.map((t, i) => (
              <View key={t.item.id} className="min-h-tap flex-row items-center gap-3">
                <View className="h-8 w-8 items-center justify-center rounded-full bg-green-tint">
                  <Text className="font-label text-label text-green-ink">{i + 1}</Text>
                </View>
                <Text className="flex-1 font-body-semibold text-body text-ink" numberOfLines={1}>
                  {itemTitle(data, t.item)}
                </Text>
                <Text className="font-body text-small text-ink-muted">{t.qty} sold</Text>
              </View>
            ))
          )}
          <Button label="See all sales" variant="link" iconRight="chevron-right" onPress={() => router.navigate('/sales')} />
        </Card>

        <View className="flex-row gap-3">
          <Button label="Record sale" icon="plus" fullWidth={false} onPress={() => router.push('/record-sale/find')} />
          <Button
            label="Add expense"
            icon="receipt"
            variant="secondary"
            fullWidth={false}
            onPress={() => router.push('/add-expense')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** "Amaka: 1 fixed, 1 cancelled · Tunde: 1 fixed" */
function changesByPerson(data: Parameters<typeof personName>[0], changes: StaffSaleChange[]): string {
  const people = [...new Set(changes.map((c) => c.byId))];
  return people
    .map((id) => {
      const mine = changes.filter((c) => c.byId === id);
      const fixed = mine.filter((c) => c.kind === 'fixed').length;
      const cancelled = mine.length - fixed;
      return `${personName(data, id)}: ${[fixed ? `${fixed} fixed` : '', cancelled ? `${cancelled} cancelled` : ''].filter(Boolean).join(', ')}`;
    })
    .join(' · ');
}

/** "yesterday", "today", or "on Tue 8 Dec" inside a sentence. */
const dayWords = (day: string) => (/^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : `on ${day}`);
