/** Screen 10 — Product detail (owner and managers only: shows the buying price). */
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StockBadge } from '@/components/shop/ItemRow';
import { Button, Card, EmptyState, ScreenHeader, StatTile, StatusCard, useToast } from '@/components/ui';
import { findItem, itemTitle, levelOf, personName, piecesSold } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { describePieces } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { daysAgo, formatTime, relativeDay } from '@/lib/time';

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useShop();
  const { role } = useSession();
  const now = useNow();
  const toast = useToast();
  const item = findItem(data, id);

  if (role !== 'owner') {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Product" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner can see this" message="Buying prices and profit stay on the owner's login." className="mt-4" />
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

  const family = data.families.find((f) => f.id === item.familyId)?.name ?? '';
  const sold30 = piecesSold(data, item.id, daysAgo(now, 30));

  const activity = [
    ...data.sales
      .filter((s) => !s.voided && s.lines.some((l) => l.itemId === item.id))
      .map((s) => ({
        at: s.at,
        text: `Sold ${s.lines.find((l) => l.itemId === item.id)!.qty} · ${personName(data, s.staffId)}`,
        added: false,
      })),
    ...data.batches
      .filter((b) => b.itemId === item.id)
      .map((b) => ({ at: b.at, text: `Added ${describePieces(b.pieces, item.piecesPerPack, item.packWord)} (${b.pieces})`, added: true })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 5);

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Product" back action={{ label: 'Edit', onPress: () => toast.show('Editing products is coming next') }} />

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
          <StatTile size="sm" label="Buying price" value={`${formatKobo(item.avgCost)} each`} />
          <StatTile size="sm" label="Selling price" value={`${formatKobo(item.sellingPrice)} each`} />
        </View>
        <View className="flex-row gap-3">
          <StatTile size="sm" label="Lowest price" value={item.minPrice ? formatKobo(item.minPrice) : 'Not set'} />
          <StatTile size="sm" label="Stock on shelf is worth" amount={Math.max(item.pieces, 0) * item.sellingPrice} />
        </View>
        <View className="flex-row gap-3">
          <StatTile size="sm" label="Warn me at" value={`${item.lowStockLevel} pieces`} />
          <StatTile size="sm" label="Sold (30 days)" value={String(sold30)} />
        </View>

        <Card title="Recent activity">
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

        <View className="flex-row gap-3">
          <Button label="Add stock" fullWidth={false} onPress={() => toast.show('Add stock is coming next')} />
          <Button label="Edit prices" variant="secondary" fullWidth={false} onPress={() => toast.show('Edit prices is coming next')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
