/**
 * Screen 9 — Stock tab: worth, search, filters, family-grouped list. The owner's, and managers' too. Money shows only
 * to those who may see it; so does Not selling, which needs everyone's sales.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FamilyHeader, StockRow } from '@/components/shop/ItemRow';
import { Button, ChipGroup, EmptyState, SearchField, StatTile, StatusCard } from '@/components/ui';
import { allMoneySpent, countsToReview, itemTitle, levelOf, notSellingIds } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { stockOnShelfWorth } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatDate } from '@/lib/time';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'low', label: 'Low' },
  { value: 'out', label: 'Out' },
  { value: 'not-selling', label: 'Not selling' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

export function StockView() {
  const { data, stockCheckDraft } = useShop();
  const { seesMoney, managesStock } = useSession();
  const toReview = countsToReview(data).length;
  const now = useNow();
  const lastCheck = data.stockChecks.filter((c) => c.rows.length > 1).at(-1);
  const params = useLocalSearchParams<{ filter?: Filter }>();
  const [filter, setFilter] = useState<Filter>(params.filter ?? 'all');
  const [query, setQuery] = useState('');

  const notSelling = useMemo(() => notSellingIds(data, now), [data, now]);
  const worth = stockOnShelfWorth(data.items);
  const filters = seesMoney ? FILTERS : FILTERS.filter((f) => f.value !== 'not-selling');

  const q = query.trim().toLowerCase();
  const visible = data.items.filter((i) => {
    if (q && !itemTitle(data, i).toLowerCase().includes(q)) return false;
    const level = levelOf(i);
    if (filter === 'low') return level === 'low' || level === 'out';
    if (filter === 'out') return level === 'out';
    if (filter === 'not-selling') return notSelling.has(i.id);
    return true;
  });
  // Families start folded so a big shop isn't one long scroll. Searching or filtering opens them all.
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const forceOpen = q.length > 0 || filter !== 'all';
  const toggleFamily = (id: string) =>
    setOpenIds((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const groups = data.families
    .map((f) => ({ family: f, items: visible.filter((i) => i.familyId === f.id) }))
    .filter((g) => g.items.length > 0);

  if (!managesStock) return null;

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <View className="flex-row items-baseline justify-between">
          <Text accessibilityRole="header" className="font-display text-title text-ink">
            Stock
          </Text>
          <Text className="font-body-semibold text-small text-ink-muted">
            {data.items.length} items{seesMoney ? ` · ${formatKobo(worth)}` : ''}
          </Text>
        </View>

        {seesMoney ? (
          <View className="flex-row gap-3">
            <StatTile size="sm" label="Money spent" amount={allMoneySpent(data)} />
            <StatTile size="sm" label="Stock on shelf is worth" amount={worth} />
          </View>
        ) : null}

        <SearchField value={query} onChangeText={setQuery} placeholder="Search stock" label="Search stock" />
        <ChipGroup label="Show" options={filters} value={filter} onChange={setFilter} />

        {groups.length === 0 ? (
          q ? (
            <>
              <EmptyState
                icon="search"
                title={`Nothing matches “${query.trim()}”`}
                message="Check the spelling, or add it as a new product in your stock."
              />
              <Button
                label="Add new product"
                variant="secondary"
                icon="plus"
                onPress={() => router.push({ pathname: '/add-stock/new', params: { name: query.trim() } })}
              />
            </>
          ) : (
            <EmptyState icon="check-circle" title="Nothing here" message="No items match this filter right now." />
          )
        ) : (
          groups.map((g) => {
            const open = forceOpen || openIds.has(g.family.id);
            const low = g.items.filter((i) => levelOf(i) !== 'ok').length;
            return (
            <View key={g.family.id} className="gap-2">
              <FamilyHeader
                name={g.family.name}
                count={g.items.length}
                open={open}
                onToggle={forceOpen ? undefined : () => toggleFamily(g.family.id)}
                note={low ? `${low} low or out` : undefined}
              />
              {open ? g.items.map((i) => (
                <StockRow
                  key={i.id}
                  title={i.name}
                  pieces={i.pieces}
                  level={levelOf(i)}
                  subtitle={seesMoney && notSelling.has(i.id) ? 'Not sold in 3 weeks' : undefined}
                  onPress={() => router.push({ pathname: '/product/[id]', params: { id: i.id } })}
                />
              )) : null}
            </View>
            );
          })
        )}

        <Button label="Add stock" icon="plus" className="mt-2" onPress={() => router.push('/add-stock/find')} />
        <Button
          label={
            stockCheckDraft && stockCheckDraft.itemIds.length > 1
              ? `Continue stock check (${Object.keys(stockCheckDraft.counts).length} of ${stockCheckDraft.itemIds.length} counted)`
              : 'Stock check: count your shelf'
          }
          variant="secondary"
          icon="list"
          onPress={() => {
            // Carry on with a count in progress; otherwise choose what to count.
            if (stockCheckDraft && stockCheckDraft.itemIds.length > 1) router.push('/stock-check');
            else router.push('/stock-check/choose');
          }}
        />
        {toReview ? (
          <StatusCard
            tone="amber"
            icon="clipboard"
            title={`Staff counts to check: ${toReview} ${toReview === 1 ? 'item' : 'items'}`}
            onPress={() => router.push('/stock-check/review')}
          />
        ) : null}
        {lastCheck ? (
          <Text className="text-center font-body text-small text-ink-muted">Last stock check: {formatDate(lastCheck.at)}</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
