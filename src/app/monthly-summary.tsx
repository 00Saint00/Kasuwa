/**
 * Screen 28 — Monthly summary: the owner's month on one page. Profit first, then money made, shop expenses,
 * money spent on stock and what the shelf is worth; the top and slow items; each salesperson's handovers
 * (never ranked by sales); discounts given; and the prices the owner changed, with why.
 * Share sends a picture of the main figures (for WhatsApp), or a short text version. Staff are left out of both.
 */
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, ChipGroup, Icon, type IconName, NairaText, ScreenHeader, StatTile, StatusCard, useToast } from '@/components/ui';
import { findItem, itemTitle, monthlySummary, type MonthlySummary } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import type { ShopData } from '@/data/types';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatDate } from '@/lib/time';
import { colors } from '@/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Which = 'this' | 'last';

export default function MonthlySummaryScreen() {
  const { data } = useShop();
  const { role, staffMode } = useSession();
  const now = useNow();
  const toast = useToast();
  const [which, setWhich] = useState<Which>('this');
  /** The picture that gets shared: drawn off screen at a fixed width so it looks the same on every phone. */
  const picture = useRef<React.ComponentRef<typeof View>>(null);

  if (role !== 'owner') {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Monthly summary" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner can see this" />
      </SafeAreaView>
    );
  }

  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const monthStart = which === 'this' ? thisMonth : lastMonth;
  const monthName = `${MONTHS[monthStart.getMonth()]} ${monthStart.getFullYear()}`;
  const m = monthlySummary(data, monthStart, now, staffMode);
  const options = [
    { value: 'this', label: `${MONTHS[thisMonth.getMonth()]} so far` },
    { value: 'last', label: MONTHS[lastMonth.getMonth()] },
  ] as const;

  const shareAsText = async () => {
    try {
      await Share.share({ message: shareText(data, monthName, m) });
    } catch {
      toast.show("Sharing doesn't work on this device");
    }
  };

  const share = async () => {
    // Web browsers can't share a picture this way, so they get the text.
    if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) return shareAsText();
    try {
      const uri = await captureRef(picture as unknown as Parameters<typeof captureRef>[0], { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `${data.shop.name} · ${monthName}` });
    } catch {
      toast.show("Couldn't make the picture. Sending it as text instead.");
      await shareAsText();
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Monthly summary" back action={{ label: 'Share', onPress: share }} />
        <ChipGroup label="Which month" options={options} value={which} onChange={setWhich} />

        <View className="gap-1 rounded-card bg-green p-card">
          <Text className="font-body-semibold text-small text-white">
            {monthName} · {data.shop.name}
          </Text>
          <View className="flex-row items-baseline justify-between">
            <Text className="font-label text-label text-white">{m.profit < 0 ? 'Loss' : 'Profit'}</Text>
            <NairaText amount={Math.abs(m.profit)} size="display" tone="white" />
          </View>
          <Text className="font-body text-small text-white">
            Money made − cost of items sold − shop expenses{m.stockMissing ? ' − stock missing' : ''}
            {m.current ? ' · so far this month' : ''}
          </Text>
        </View>

        <View className="flex-row gap-3">
          <StatTile size="sm" label="Money made" amount={m.moneyMade} hint={`${m.salesCount} sales`} className="flex-1" />
          <StatTile size="sm" label="Shop expenses" amount={m.shopExpenses} onPress={() => router.push('/expenses')} className="flex-1" />
        </View>
        <View className="flex-row gap-3">
          <StatTile size="sm" label="Money spent on stock" amount={m.moneySpent} className="flex-1" />
          <StatTile size="sm" label="Stock on shelf is worth" amount={m.stockWorth} hint="Today" className="flex-1" />
        </View>
        {m.stockMissing ? (
          <StatusCard
            tone="red"
            title={`Stock missing: ${formatKobo(m.stockMissing)}`}
            message="At your buying price, from stock counts you accepted. It comes off your profit."
          />
        ) : null}

        <Card title="Top 3 items">
          {m.top.length === 0 ? (
            <Text className="font-body text-body text-ink-muted">No sales this month.</Text>
          ) : (
            m.top.map((t) => (
              <ItemLine
                key={t.item.id}
                onPress={() => router.push({ pathname: '/product/[id]', params: { id: t.item.id } })}
                name={itemTitle(data, t.item)}
                detail={`${t.qty} sold`}
                amount={t.value}
              />
            ))
          )}
        </Card>

        <Card title="Not selling">
          {m.slow.length === 0 ? (
            <Text className="font-body text-body text-ink-muted">Everything on your shelf sold in the last 3 weeks.</Text>
          ) : (
            m.slow.map((s) => {
              const item = findItem(data, s.itemId);
              if (!item) return null;
              return (
                <Pressable
                  key={s.itemId}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/product/[id]', params: { id: s.itemId } })}
                  className="min-h-tap flex-row items-center gap-2 rounded-sm active:bg-paper-sunk">
                  <Icon name="alert-triangle" size={16} color={colors.amber.ink} />
                  <Text className="flex-1 font-body text-body text-ink">{itemTitle(data, item)}</Text>
                  <Text className="font-body text-small text-ink-muted">
                    {s.daysSinceSale === null ? 'never sold' : `${s.daysSinceSale} days not sold`}
                  </Text>
                </Pressable>
              );
            })
          )}
          {m.slow.length ? (
            <Text className="font-body text-small text-ink-muted">
              {formatKobo(m.slow.reduce((t, s) => t + s.tiedUp, 0))} of your money is sitting on the shelf in these.
            </Text>
          ) : null}
        </Card>

        {m.staff.length ? (
          <Card title="Staff handovers">
            {m.staff.map(({ person, month }) => {
              const tone: { icon: IconName; color: string; text: string } =
                month.daysWithMoneyMissing > 0
                  ? { icon: 'alert-circle', color: colors.red.DEFAULT, text: `money missing on ${month.daysWithMoneyMissing} ${month.daysWithMoneyMissing === 1 ? 'day' : 'days'} · ${formatKobo(month.moneyGap)}` }
                  : month.sellingDays === 0
                    ? { icon: 'minus', color: colors.ink.muted, text: 'no sales this month' }
                    : { icon: 'check-circle', color: colors.green.ink, text: 'money matched every day' };
              return (
                <Pressable
                  key={person.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/person/[id]', params: { id: person.id } })}
                  className="min-h-tap flex-row items-center gap-2 rounded-sm active:bg-paper-sunk">
                  <Icon name={tone.icon} size={16} color={tone.color} />
                  <Text className={`flex-1 font-body text-body ${month.daysWithMoneyMissing ? 'text-red' : 'text-ink'}`}>
                    {person.name}: {tone.text}
                  </Text>
                </Pressable>
              );
            })}
            <View className="flex-row items-center justify-between border-t border-paper-line pt-2">
              <Text className="font-body text-body text-ink-muted">Discounts given</Text>
              <NairaText amount={m.discounts} size="label" />
            </View>
          </Card>
        ) : (
          <Card>
            <View className="flex-row items-center justify-between">
              <Text className="font-body text-body text-ink-muted">Discounts given</Text>
              <NairaText amount={m.discounts} size="label" />
            </View>
          </Card>
        )}

        <Card title={`Prices you changed in ${MONTHS[monthStart.getMonth()]}`}>
          {m.priceChanges.length === 0 ? (
            <Text className="font-body text-body text-ink-muted">You didn&apos;t change any selling prices.</Text>
          ) : (
            m.priceChanges.map((c) => {
              const item = findItem(data, c.itemId);
              if (!item) return null;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/product/[id]', params: { id: c.itemId } })}
                  className="min-h-tap gap-0.5 rounded-sm py-1 active:bg-paper-sunk">
                  <Text className="font-label text-label text-ink">{itemTitle(data, item)}</Text>
                  <Text className="font-body text-small text-ink">
                    {formatKobo(c.from)} → {formatKobo(c.to)} {c.packWord ? `a ${c.packWord} ` : ''}on {formatDate(c.at)}
                  </Text>
                  {c.why ? <Text className="font-body text-small text-ink-muted">Why: {c.why}</Text> : null}
                </Pressable>
              );
            })
          )}
        </Card>

        <Button label="Share as picture" icon="share" onPress={share} />
        <Button label="Share as text instead" variant="link" onPress={shareAsText} />
        <Text className="text-center font-body text-small text-ink-muted">
          Shares the main figures, for WhatsApp. Staff names and handovers are left out.
        </Text>
      </ScrollView>

      {Platform.OS !== 'web' ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View ref={picture} collapsable={false} style={{ width: 360 }}>
            <SharePicture data={data} monthName={monthName} m={m} />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function ItemLine({ name, detail, amount, onPress }: { name: string; detail: string; amount: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="min-h-tap flex-row items-center gap-2 rounded-sm active:bg-paper-sunk">
      <View className="flex-1">
        <Text className="font-body text-body text-ink">{name}</Text>
        <Text className="font-body text-small text-ink-muted">{detail}</Text>
      </View>
      <NairaText amount={amount} size="label" />
    </Pressable>
  );
}

/** The picture for WhatsApp: shop and month, profit, the four main figures and the top items. */
function SharePicture({ data, monthName, m }: { data: ShopData; monthName: string; m: MonthlySummary }) {
  const line = (label: string, amount: number) => (
    <View key={label} className="flex-row items-baseline justify-between border-t border-paper-line py-2">
      <Text className="font-body text-body text-ink">{label}</Text>
      <NairaText amount={amount} size="label" />
    </View>
  );
  return (
    <View className="gap-3 bg-paper p-5">
      <View className="gap-1 rounded-card bg-green p-card">
        <Text className="font-body-semibold text-small text-white">
          {data.shop.name} · {monthName}
          {m.current ? ' (so far)' : ''}
        </Text>
        <Text className="font-label text-label text-white">{m.profit < 0 ? 'Loss' : 'Profit'}</Text>
        <NairaText amount={Math.abs(m.profit)} size="display" tone="white" />
      </View>
      <View className="rounded-card border border-paper-line bg-paper-card px-card">
        <View className="py-2">
          <Text className="font-label text-label text-ink-muted">This month</Text>
        </View>
        {line('Money made', m.moneyMade)}
        {line('Shop expenses', m.shopExpenses)}
        {m.stockMissing ? line('Stock missing', m.stockMissing) : null}
        {line('Money spent on stock', m.moneySpent)}
        {line('Stock on shelf is worth', m.stockWorth)}
      </View>
      {m.top.length ? (
        <View className="rounded-card border border-paper-line bg-paper-card px-card">
          <View className="py-2">
            <Text className="font-label text-label text-ink-muted">Top items</Text>
          </View>
          {m.top.map((t) => (
            <View key={t.item.id} className="flex-row items-baseline justify-between gap-2 border-t border-paper-line py-2">
              <Text className="flex-1 font-body text-body text-ink">
                {itemTitle(data, t.item)} · {t.qty} sold
              </Text>
              <NairaText amount={t.value} size="label" />
            </View>
          ))}
        </View>
      ) : null}
      <Text className="text-center font-body text-small text-ink-muted">Made with Ṣówóná</Text>
    </View>
  );
}

/** Plain text for WhatsApp. Leaves out staff, so it can go into a family or business group. */
function shareText(data: ShopData, monthName: string, m: MonthlySummary): string {
  const top = m.top.map((t) => `• ${itemTitle(data, t.item)}: ${t.qty} sold, ${formatKobo(t.value)}`);
  return [
    `${data.shop.name} · ${monthName}${m.current ? ' (so far)' : ''}`,
    '',
    `${m.profit < 0 ? 'Loss' : 'Profit'}: ${formatKobo(Math.abs(m.profit))}`,
    `Money made: ${formatKobo(m.moneyMade)}`,
    `Shop expenses: ${formatKobo(m.shopExpenses)}`,
    ...(m.stockMissing ? [`Stock missing: ${formatKobo(m.stockMissing)}`] : []),
    `Money spent on stock: ${formatKobo(m.moneySpent)}`,
    `Stock on shelf is worth: ${formatKobo(m.stockWorth)}`,
    ...(top.length ? ['', 'Top items:', ...top] : []),
    '',
    'Sent from Ṣówóná',
  ].join('\n');
}
