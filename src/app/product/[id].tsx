/** Screen 10 — Product detail (owner and managers; money only for those who may see it). */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StockBadge } from '@/components/shop/ItemRow';
import { Button, Card, EmptyState, PeriodTabs, ScreenHeader, StatTile, StatusCard } from '@/components/ui';
import { differenceReasonLabel } from '@/data/labels';
import { findItem, itemTitle, itemFigures, levelOf, personName } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { describePieces, lineCountText } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { daysAgo, formatDate, formatTime, relativeDay } from '@/lib/time';

const DAYS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: 'all', label: 'All' },
] as const;
type Days = (typeof DAYS)[number]['value'];

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, startStockCheck } = useShop();
  const { managesStock, seesMoney, personId } = useSession();
  const now = useNow();
  const [days, setDays] = useState<Days>('30');
  const item = findItem(data, id);
  const history = data.priceChanges.filter((p) => p.itemId === id).sort((a, b) => b.at.getTime() - a.at.getTime());

  if (!managesStock) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Product" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner and managers can see this" className="mt-4" />
      </SafeAreaView>
    );
  }

  if (!item) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Product" back />
        <EmptyState icon="stock" title="Product not found" message="It may have been removed." />
      </SafeAreaView>
    );
  }

  // Without the money switch, a manager's phone holds only their own sales, deliveries and checks.
  const mine = (byId: string) => seesMoney || byId === personId;
  const family = data.families.find((f) => f.id === item.familyId)?.name ?? '';
  const made = itemFigures(data, item.id, days === 'all' ? new Date(0) : daysAgo(now, Number(days)));

  const activity = [
    ...data.sales
      .filter((s) => !s.voided && mine(s.staffId) && s.lines.some((l) => l.itemId === item.id))
      .map((s) => ({
        at: s.at,
        text: `Sold ${s.lines.filter((l) => l.itemId === item.id).map(lineCountText).join(' + ')} · ${personName(data, s.staffId)}`,
        added: false,
      })),
    ...data.stockChecks.filter((c) => mine(c.byId)).flatMap((c) =>
      c.rows
        .filter((r) => r.itemId === item.id && r.counted !== r.recorded)
        .map((r) => ({
          at: c.at,
          text: `Stock check: ${Math.abs(r.counted - r.recorded)} ${r.counted < r.recorded ? 'missing' : 'extra'} (${differenceReasonLabel(r.reason) ?? 'no reason'})`,
          added: r.counted > r.recorded,
        })),
    ),
    ...data.batches
      .filter((b) => b.itemId === item.id && mine(b.byId))
      .map((b) => ({ at: b.at, text: `Added ${describePieces(b.pieces, item.piecesPerPack, item.packWord)} (${b.pieces})`, added: true })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 5);

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Product" back action={{ label: 'Edit', onPress: () => router.push({ pathname: '/edit-product/[id]', params: { id: item.id } }) }} />

        <Card>
          <Text accessibilityRole="header" className="font-display text-heading text-ink">
            {itemTitle(data, item)}
          </Text>
          <Text className="font-body text-small text-ink-muted">
            {family} · {item.packWord} of {item.piecesPerPack} {item.piecesPerPack === 1 ? 'piece' : 'pieces'}
          </Text>
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-baseline gap-2">
              <Text className="font-display text-display text-ink">{Math.max(item.pieces, 0)}</Text>
              <Text className="font-body text-body text-ink-muted">pieces left</Text>
            </View>
            {levelOf(item) === 'ok' ? (
              <Text className="font-body text-small text-ink-muted">{describePieces(item.pieces, item.piecesPerPack, item.packWord)}</Text>
            ) : (
              <StockBadge pieces={item.pieces} level={levelOf(item)} />
            )}
          </View>
        </Card>

        <View className="flex-row gap-3">
          {seesMoney ? <StatTile size="sm" label="Buying price" value={`${formatKobo(item.avgCost)} each`} /> : null}
          <StatTile size="sm" label="Selling price" value={`${formatKobo(item.sellingPrice)} each`} hint={
              [
                item.packPrice ? `${formatKobo(item.packPrice)} a ${item.packWord}` : '',
                item.groupPrice ? `${item.groupSize} for ${formatKobo(item.groupPrice)}` : '',
              ]
                .filter(Boolean)
                .join(' · ') || undefined
            } />
        </View>
        {seesMoney ? <StatTile size="sm" label="Stock on shelf is worth" amount={Math.max(item.pieces, 0) * item.sellingPrice} /> : null}
        <StatTile size="sm" label="Warn me at" value={`${item.lowStockLevel} pieces`} />

        {seesMoney ? (
          <Card title="What this product made">
            <PeriodTabs label="Show" options={DAYS} value={days} onChange={setDays} />
            <View className="flex-row gap-3">
              <StatTile size="sm" label="Money made" amount={made.value} hint={`${made.qty} ${made.qty === 1 ? 'piece' : 'pieces'} sold`} />
              <StatTile size="sm" label="Profit" amount={made.profit} hint="Before shop expenses" />
            </View>
          </Card>
        ) : null}

        <Card title={seesMoney ? 'Recent activity' : 'What you did lately'}>
          {activity.length === 0 ? (
            <Text className="font-body text-body text-ink-muted">Nothing yet.</Text>
          ) : (
            activity.map((a, i) => (
              <View key={i} className="flex-row items-center justify-between gap-2">
                <Text className={`flex-1 font-body text-body ${a.added ? 'text-green-ink' : 'text-ink'}`}>
                  {a.added ? '+ ' : '− '}
                  {a.text}
                </Text>
                <Text className="font-body text-small text-ink-muted">
                  {relativeDay(a.at, now)} {formatTime(a.at)}
                </Text>
              </View>
            ))
          )}
        </Card>

        {seesMoney && history.length ? (
          <Card title="Price history">
            {history.map((p) => (
              <View key={p.id} className="gap-0.5">
                <Text className="font-body-semibold text-body text-ink">
                  {formatDate(p.at)} · {p.packWord ? `Price a ${p.packWord}` : 'Selling price'} {formatKobo(p.from)} → {formatKobo(p.to)}
                </Text>
                {p.why ? <Text className="font-body text-small text-ink-muted">{p.why}</Text> : null}
              </View>
            ))}
          </Card>
        ) : null}

        <Button
          label="Adjust stock (damaged, expired, missing)"
          variant="link"
          icon="edit"
          onPress={() => {
            startStockCheck([item.id]);
            router.push('/stock-check');
          }}
        />
        <View className="flex-row gap-3">
          <Button label="Add stock" fullWidth={false} onPress={() => router.push({ pathname: '/add-stock/[id]', params: { id: item.id } })} />
          <Button label="Edit prices" variant="secondary" fullWidth={false} onPress={() => router.push({ pathname: '/edit-product/[id]', params: { id: item.id, part: 'prices' } })} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
