/**
 * Screen 19 / 19b — Best and slow sellers, the second view of the Sales tab (owner only).
 * Every item ranked for the period, sorted the way the owner chooses; each family's share of the money;
 * and stock that isn't selling, with the money tied up in it. Tap an item to open it.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, ChipGroup, EmptyState, Icon, NairaText, StatusCard } from '@/components/ui';
import { bestAndSlow, findItem, itemTitle } from '@/data/selectors';
import type { ShopData } from '@/data/types';
import { NOT_SELLING_DAYS, type SellerSort } from '@/domain';
import { formatKobo } from '@/lib/naira';
import type { Period } from '@/lib/time';
import { colors } from '@/theme';

const SORTS = [
  { value: 'most-sold', label: 'Most sold' },
  { value: 'least-sold', label: 'Least sold' },
  { value: 'most-money', label: 'Most money' },
  { value: 'most-profit', label: 'Most profit' },
] as const satisfies readonly { value: SellerSort; label: string }[];

const SORT_NOTE: Record<SellerSort, string> = {
  'most-sold': 'By pieces sold',
  'least-sold': 'Fewest pieces first',
  'most-money': 'By money made',
  'most-profit': 'By profit (after buying price)',
};

/** Show this many, then "Show all". */
const FIRST = 10;

export function BestAndSlow({ data, period, now }: { data: ShopData; period: Period; now: Date }) {
  const [sort, setSort] = useState<SellerSort>('most-sold');
  const [showAll, setShowAll] = useState(false);
  const r = useMemo(() => bestAndSlow(data, period, sort, now), [data, period, sort, now]);

  if (r.tooEarly) {
    return (
      <EmptyState
        icon="sales"
        title="Check back in a week"
        message="Best and slow sellers need a few days of sales before they mean anything."
      />
    );
  }

  const shown = showAll ? r.rankings : r.rankings.slice(0, FIRST);
  const familyName = (id: string) => data.families.find((f) => f.id === id)?.name ?? 'Other';
  const open = (itemId: string) => router.push({ pathname: '/product/[id]', params: { id: itemId } });

  return (
    <View className="gap-3">
      <Text className="font-label text-label text-ink">Sort by</Text>
      <ChipGroup label="Sort by" options={SORTS} value={sort} onChange={setSort} />

      {!r.soldAnything ? (
        <StatusCard tone="grey" title="No sales in this period yet" message="Everything shows 0 sold. Try Week or Month." />
      ) : null}

      <Card title={sort === 'least-sold' ? 'Least sold' : 'Best sellers'} aside={SORT_NOTE[sort]}>
        {shown.map((row) => {
          const item = findItem(data, row.itemId);
          if (!item) return null;
          const none = row.qty === 0;
          const figure = sort === 'most-profit' ? row.profit : row.value;
          return (
            <Pressable
              key={row.itemId}
              accessibilityRole="button"
              accessibilityLabel={`Number ${row.rank}, ${itemTitle(data, item)}, ${row.qty} sold, ${formatKobo(row.value)} made${sort === 'most-profit' ? `, ${formatKobo(row.profit)} profit` : ''}`}
              onPress={() => open(row.itemId)}
              className="min-h-tap flex-row items-center gap-3 rounded-sm active:bg-paper-sunk">
              <View className={`h-8 w-8 items-center justify-center rounded-full ${none ? 'bg-paper-sunk' : 'bg-green-tint'}`}>
                <Text className={`font-label text-small ${none ? 'text-ink-muted' : 'text-green-ink'}`}>{row.rank}</Text>
              </View>
              <View className="flex-1">
                <Text className="font-body-semibold text-body text-ink" numberOfLines={1}>
                  {itemTitle(data, item)}
                </Text>
                <Text className={`font-body text-small ${none ? 'text-ink-muted' : 'text-ink-muted'}`}>
                  {none ? 'None sold' : `${row.qty} sold`}
                  {sort === 'most-profit' && !none ? ` · ${formatKobo(row.value)} made` : ''}
                </Text>
              </View>
              <NairaText amount={figure} size="label" tone={none ? 'muted' : figure < 0 ? 'red' : 'ink'} />
            </Pressable>
          );
        })}
        {r.rankings.length > FIRST ? (
          <Button
            label={showAll ? 'Show fewer' : `Show all ${r.rankings.length} items`}
            variant="link"
            onPress={() => setShowAll((x) => !x)}
          />
        ) : null}
      </Card>

      {r.families.length > 1 ? (
        <View className="gap-2">
          <Text accessibilityRole="header" className="font-label text-caption uppercase tracking-wider text-ink-muted">
            By family
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {r.families.map((f) => (
              <View
                key={f.familyId}
                accessible
                accessibilityLabel={`${familyName(f.familyId)}: ${formatKobo(f.value)}, ${f.percent} percent of money made`}
                className="min-w-[30%] flex-1 gap-0.5 rounded-card border border-paper-line bg-paper-card p-3">
                <Text className="font-body text-small text-ink-muted" numberOfLines={1}>
                  {familyName(f.familyId)}
                </Text>
                <NairaText amount={f.value} size="label" />
                <Text className="font-label text-small text-green-ink">{f.percent}%</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {r.notSelling.length ? (
        <View className="gap-2 rounded-card bg-amber-tint p-card">
          <View className="flex-row items-center gap-1.5">
            <Icon name="alert-triangle" size={16} color={colors.amber.ink} />
            <Text accessibilityRole="header" className="font-label text-caption uppercase tracking-wider text-amber-ink">
              Not selling
            </Text>
          </View>
          {r.notSelling.map((n) => {
            const item = findItem(data, n.itemId);
            if (!item) return null;
            return (
              <Pressable
                key={n.itemId}
                accessibilityRole="button"
                accessibilityLabel={`${itemTitle(data, item)}: ${n.pieces} on the shelf, ${formatKobo(n.tiedUp)} tied up`}
                onPress={() => open(n.itemId)}
                className="min-h-tap justify-center rounded-sm active:bg-amber-line">
                <Text className="font-label text-label text-ink">{itemTitle(data, item)}</Text>
                <Text className="font-body text-small text-amber-ink">
                  {formatKobo(n.tiedUp)} on the shelf ({n.pieces} {n.pieces === 1 ? 'piece' : 'pieces'}) ·{' '}
                  {n.daysSinceSale === null ? 'never sold' : `not sold in ${n.daysSinceSale} days`}
                </Text>
              </Pressable>
            );
          })}
          <Text className="font-body text-small text-ink">
            Money tied up is what you paid. Try a lower price, or don&apos;t buy more until it moves.
          </Text>
        </View>
      ) : (
        <StatusCard tone="green" title={`Everything on your shelf sold in the last ${NOT_SELLING_DAYS} days`} />
      )}
    </View>
  );
}
