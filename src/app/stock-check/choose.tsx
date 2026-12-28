/**
 * What to count: every item in the shop with a tick box, grouped by family, with search. Quick buttons tick a
 * whole group at once (everything, low or out, not counted lately, one family); any item can be unticked.
 * The owner or a manager counts them or asks staff to count them. A salesperson counts them blind:
 * no figures from the records show here.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { StockBadge } from '@/components/shop/ItemRow';
import { Button, Chip, Icon, ScreenHeader, SearchField, useToast } from '@/components/ui';
import { itemTitle, lastCountedAt, levelOf } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import type { Item } from '@/data/types';
import { useSession } from '@/lib/session';
import { daysAgo } from '@/lib/time';
import { colors } from '@/theme';

/** Items nobody has counted for this long show under "Not counted lately". */
const NOT_COUNTED_DAYS = 30;

function Tick({ on }: { on: boolean }) {
  return (
    <View
      className={`h-6 w-6 items-center justify-center rounded-sm border-2 ${on ? 'border-green bg-green' : 'border-ink-muted bg-paper-card'}`}>
      {on ? <Icon name="check" size={16} color={colors.white} /> : null}
    </View>
  );
}

export default function ChooseCountScreen() {
  const { data, startStockCheck, startStaffCount, requestCount } = useShop();
  const { managesStock: manager, personId, staffMode } = useSession();
  const now = useNow();
  const toast = useToast();

  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');

  const lastCounted = useMemo(() => lastCountedAt(data), [data]);
  const groups = useMemo(
    () =>
      data.families
        .map((f) => ({ family: f, items: data.items.filter((i) => i.familyId === f.id) }))
        .filter((g) => g.items.length > 0),
    [data.families, data.items],
  );

  const cutoff = daysAgo(now, NOT_COUNTED_DAYS);
  const quick: { label: string; ids: string[] }[] = [
    { label: 'Everything', ids: data.items.map((i) => i.id) },
    { label: 'Low or out', ids: data.items.filter((i) => levelOf(i) !== 'ok').map((i) => i.id) },
    {
      label: `Not counted in ${NOT_COUNTED_DAYS} days`,
      ids: data.items.filter((i) => !lastCounted.get(i.id) || lastCounted.get(i.id)! < cutoff).map((i) => i.id),
    },
  ].filter((q) => q.ids.length > 0);

  const allPicked = (ids: string[]) => ids.length > 0 && ids.every((id) => picked.has(id));
  /** Tick the whole group, or untick it if it is all ticked already. */
  const toggleGroup = (ids: string[]) =>
    setPicked((p) => {
      const next = new Set(p);
      if (allPicked(ids)) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  const toggle = (id: string) => toggleGroup([id]);

  // Families start folded; tap the name to open. Searching opens them all.
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggleFamily = (id: string) =>
    setOpenIds((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const q = query.trim().toLowerCase();
  const shown = groups
    .map((g) => ({
      ...g,
      items: q ? g.items.filter((i) => itemTitle(data, i).toLowerCase().includes(q)) : g.items,
    }))
    .filter((g) => g.items.length > 0);

  // Counting order follows the shelf: family by family, as in the list.
  const ids = groups.flatMap((g) => g.items).filter((i) => picked.has(i.id)).map((i) => i.id);
  const n = ids.length;
  const what = `${n} ${n === 1 ? 'item' : 'items'}`;

  const countMyself = () => {
    if (!n) return;
    if (manager) {
      startStockCheck(ids);
      router.replace('/stock-check');
    } else {
      startStaffCount(personId, ids);
      router.replace('/stock-check/staff');
    }
  };

  const askStaff = () => {
    if (!n) return;
    requestCount(ids, personId);
    toast.show(`Your staff will see a request to count ${what}`);
    router.back();
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="What to count?" back />
        <Text className="font-body text-body text-ink-muted">Tick the items you want to count. The buttons tick a whole group.</Text>

        <View className="flex-row flex-wrap gap-2">
          {quick.map((g) => (
            <Chip key={g.label} role="checkbox" label={g.label} selected={allPicked(g.ids)} onPress={() => toggleGroup(g.ids)} />
          ))}
        </View>

        <SearchField value={query} onChangeText={setQuery} placeholder="Search your stock" label="Search your stock" />

        {shown.map(({ family, items }) => {
          const familyIds = items.map((i) => i.id);
          const on = allPicked(familyIds);
          const ticked = familyIds.filter((id) => picked.has(id)).length;
          const open = q.length > 0 || openIds.has(family.id);
          return (
            <View key={family.id} className="gap-1">
              <View className="min-h-tap flex-row items-center gap-1 rounded-card border border-paper-line bg-paper-card pl-2">
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`Tick all ${family.name}`}
                  onPress={() => toggleGroup(familyIds)}
                  hitSlop={6}
                  className="min-h-tap min-w-tap items-center justify-center rounded-sm active:bg-paper-sunk">
                  <Tick on={on} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${family.name}, ${ticked} of ${items.length} ticked. ${open ? 'Tap to hide' : 'Tap to show'}`}
                  onPress={() => toggleFamily(family.id)}
                  className="min-h-tap flex-1 flex-row items-center gap-2 pr-card active:bg-paper-sunk">
                  <Text className="flex-1 font-label text-label text-green-ink">{family.name}</Text>
                  <Text className="font-body text-small text-ink-muted">
                    {ticked ? `${ticked} of ${items.length} ticked` : `${items.length} ${items.length === 1 ? 'item' : 'items'}`}
                  </Text>
                  <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.ink.muted} />
                </Pressable>
              </View>
              {open ? (
              <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
                {items.map((i, idx) => (
                  <ItemTick
                    key={i.id}
                    title={itemTitle(data, i)}
                    item={i}
                    on={picked.has(i.id)}
                    showStock={manager}
                    first={idx === 0}
                    onPress={() => toggle(i.id)}
                  />
                ))}
              </View>
              ) : null}
            </View>
          );
        })}
        {shown.length === 0 ? (
          <Text className="py-4 text-center font-body text-body text-ink-muted">Nothing in your stock matches “{query}”.</Text>
        ) : null}
      </ScrollView>

      <View className="gap-2 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button
          label={n ? `Count ${what}${manager ? ' myself' : ''}` : 'Tick what you want to count'}
          icon="list"
          disabled={!n}
          onPress={countMyself}
        />
        {manager && staffMode ? (
          <Button label={n ? `Ask staff to count ${what}` : 'Ask staff to count'} variant="secondary" icon="staff" disabled={!n} onPress={askStaff} />
        ) : null}
        {!manager ? (
          <Text className="text-center font-body text-small text-ink-muted">Your counts go to the owner. Stock changes only when they accept.</Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function ItemTick({
  title,
  item,
  on,
  showStock,
  first,
  onPress,
}: {
  title: string;
  item: Item;
  on: boolean;
  /** The owner and managers see how many are left; staff count blind, so they don't. */
  showStock: boolean;
  first: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={title}
      onPress={onPress}
      className={`min-h-tap flex-row items-center gap-3 px-3 py-2.5 active:bg-paper-sunk ${first ? '' : 'border-t border-paper-line'}`}>
      <Tick on={on} />
      <Text className="flex-1 font-body-semibold text-body text-ink" numberOfLines={2}>
        {title}
      </Text>
      {showStock ? <StockBadge pieces={item.pieces} level={levelOf(item)} /> : null}
    </Pressable>
  );
}
