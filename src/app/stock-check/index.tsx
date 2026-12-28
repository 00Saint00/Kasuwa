/**
 * Screen 14 — Stock check: count the shelf one item at a time. "Records say 32 pieces": count and enter what you
 * see. Differences show straight away (2 fewer). "Save and finish later" keeps the count; the results come next.
 * Opened from the Stock tab (every item) or from a product's "Adjust stock" (just that item).
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, ConfirmDialog, Icon, QuantityStepper, ScreenHeader, SearchField, StatusCard } from '@/components/ui';
import { itemTitle } from '@/data/selectors';
import { useShop } from '@/data/store';
import type { Item } from '@/data/types';
import { checkRow, describePieces, summariseStockCheck } from '@/domain';
import { useSession } from '@/lib/session';
import { useStepBack } from '@/lib/stepBack';
import { colors } from '@/theme';

function DifferenceTag({ difference }: { difference: number }) {
  if (difference === 0) {
    return (
      <View className="flex-row items-center gap-1 rounded-full bg-green-tint px-2.5 py-1">
        <Icon name="check" size={14} color={colors.green.ink} />
        <Text className="font-label text-small text-green-ink">Matches</Text>
      </View>
    );
  }
  const fewer = difference < 0;
  return (
    <View className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 ${fewer ? 'bg-red-tint' : 'bg-amber-tint'}`}>
      <Icon name={fewer ? 'alert-circle' : 'alert-triangle'} size={14} color={fewer ? colors.red.DEFAULT : colors.amber.ink} />
      <Text className={`font-label text-small ${fewer ? 'text-red' : 'text-amber-ink'}`}>
        {Math.abs(difference)} {fewer ? 'fewer' : 'more'}
      </Text>
    </View>
  );
}

export default function StockCheckScreen() {
  const { data, stockCheckDraft: draft, setStockCount, cancelStockCheck } = useShop();
  const { managesStock } = useSession();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [value, setValue] = useState<number | null>(null);
  const [throwing, setThrowing] = useState(false);
  const [query, setQuery] = useState('');
  // Back goes to the item before, and leaves the count only from the first one. Nothing counted is lost.
  const steps = useStepBack<string>((id) => {
    setCurrentId(id);
    setValue(null);
  });

  if (!managesStock) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Stock check" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner and managers can do a stock check" />
      </SafeAreaView>
    );
  }

  // Opened with nothing in progress (e.g. after the app restarted): offer to start.
  if (!draft) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <View className="flex-1 gap-4">
          <ScreenHeader title="Stock check" back />
          <Card>
            <Text className="font-body text-body text-ink">
              Count what is on your shelf, one item at a time. Ṣówóná shows any difference from your records, and you say what
              happened.
            </Text>
          </Card>
          <Button label="Choose what to count" icon="list" onPress={() => router.replace('/stock-check/choose')} />
        </View>
      </SafeAreaView>
    );
  }

  // Family order, the same as the Stock tab, so counting follows the shelf.
  const items = data.families
    .flatMap((f) => data.items.filter((i) => i.familyId === f.id))
    .filter((i) => draft.itemIds.includes(i.id));
  const recordedThen = (i: Item) => draft.recorded[i.id] ?? i.pieces;
  const rows = items.map((i) => ({ itemId: i.id, recorded: recordedThen(i), counted: draft.counts[i.id] ?? null, unitCost: i.avgCost }));
  const summary = summariseStockCheck(rows);
  const allCounted = summary.counted === summary.total;

  const nextUncounted = (after?: string) => {
    const start = after ? items.findIndex((i) => i.id === after) + 1 : 0;
    const order = [...items.slice(start), ...items.slice(0, start)];
    return order.find((i) => draft.counts[i.id] === undefined && i.id !== after);
  };

  const current: Item | undefined = items.find((i) => i.id === currentId) ?? (allCounted ? undefined : nextUncounted());
  // The stepper starts at what the records say; change it to what you see on the shelf.
  const shown = current ? (value ?? draft.counts[current.id] ?? Math.max(current.pieces, 0)) : 0;
  const counted = items.filter((i) => draft.counts[i.id] !== undefined);
  const single = items.length === 1;

  const choose = (id: string) => {
    steps.remember(current?.id);
    setCurrentId(id);
    setValue(null);
  };

  const saveCurrent = () => {
    if (!current) return;
    setStockCount(current.id, shown);
    const next = nextUncounted(current.id);
    setValue(null);
    steps.remember(current.id);
    if (next) setCurrentId(next.id);
    else {
      setCurrentId(null);
      router.push('/stock-check/finish');
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title={single ? 'Adjust stock' : 'Stock check'} back={steps.back} />

        {!single ? (
          <Card>
            <View className="flex-row items-baseline justify-between">
              <Text className="font-label text-label text-ink">
                {summary.counted} of {summary.total} items counted
              </Text>
              <Text className="font-body-semibold text-small text-ink-muted">{summary.percent}%</Text>
            </View>
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: summary.percent }}
              className="h-2.5 overflow-hidden rounded-full bg-paper-sunk">
              <View className="h-full rounded-full bg-green" style={{ width: `${summary.percent}%` }} />
            </View>
          </Card>
        ) : null}

        {!single ? (
          <SearchField value={query} onChangeText={setQuery} placeholder="Jump to an item" label="Jump to an item in this count" />
        ) : null}
        {query.trim() ? (
          <Card>
            {items
              .filter((i) => itemTitle(data, i).toLowerCase().includes(query.trim().toLowerCase()))
              .map((i) => (
                <Pressable
                  key={i.id}
                  accessibilityRole="button"
                  onPress={() => {
                    choose(i.id);
                    setQuery('');
                  }}
                  className="min-h-tap flex-row items-center gap-2 rounded-sm active:bg-paper-sunk">
                  <Icon name={draft.counts[i.id] !== undefined ? 'check' : 'minus'} size={18} color={colors.ink.muted} />
                  <Text className="flex-1 font-body-semibold text-body text-ink">{itemTitle(data, i)}</Text>
                  <Text className="font-body text-small text-ink-muted">{draft.counts[i.id] !== undefined ? 'Counted' : 'Not counted'}</Text>
                </Pressable>
              ))}
          </Card>
        ) : null}

        {current ? (
          <View className="gap-3 rounded-card border-2 border-green bg-paper-card p-card">
            <Text className="font-label text-caption uppercase tracking-wider text-green-ink">Counting now</Text>
            <Text accessibilityRole="header" className="font-display text-heading text-ink">
              {itemTitle(data, current)}
            </Text>
            <Text className="font-body text-body text-ink-muted">
              Records say {Math.max(current.pieces, 0)} {current.pieces === 1 ? 'piece' : 'pieces'}. Count the shelf and enter what
              you see.
            </Text>
            <View className="flex-row flex-wrap items-center justify-between gap-3">
              <QuantityStepper value={shown} onChange={setValue} size="lg" label={`Pieces of ${itemTitle(data, current)} on the shelf`} />
              <DifferenceTag difference={shown - current.pieces} />
            </View>
            {current.piecesPerPack > 1 ? (
              <View className="flex-row flex-wrap items-center gap-2">
                <Button
                  label={`+ 1 ${current.packWord} (${current.piecesPerPack})`}
                  variant="secondary"
                  fullWidth={false}
                  onPress={() => setValue(shown + current.piecesPerPack)}
                />
                <Text className="font-body text-small text-ink-muted">= {describePieces(shown, current.piecesPerPack, current.packWord)}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <StatusCard tone="green" title="Everything is counted" message="See the results and say what happened to any difference." />
        )}

        {counted.length && !single ? (
          <Card title="Already counted" aside="Tap to count again">
            {counted.map((i) => {
              const r = checkRow({ itemId: i.id, recorded: recordedThen(i), counted: draft.counts[i.id], unitCost: i.avgCost });
              const ok = r.kind === 'matches';
              return (
                <Pressable
                  key={i.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${itemTitle(data, i)}: ${draft.counts[i.id]} counted of ${recordedThen(i)} in the records. Count again`}
                  onPress={() => choose(i.id)}
                  className="min-h-tap flex-row items-center gap-2 rounded-sm active:bg-paper-sunk">
                  <Icon name={ok ? 'check' : 'minus'} size={18} color={ok ? colors.green.ink : r.kind === 'missing' ? colors.red.DEFAULT : colors.amber.ink} />
                  <Text className="flex-1 font-body-semibold text-body text-ink">{itemTitle(data, i)}</Text>
                  <Text className={`font-body-semibold text-small ${ok ? 'text-ink-muted' : r.kind === 'missing' ? 'text-red' : 'text-amber-ink'}`}>
                    {draft.counts[i.id]} of {recordedThen(i)}
                  </Text>
                </Pressable>
              );
            })}
          </Card>
        ) : null}
      </ScrollView>

      <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        {current ? (
          <Button
            label={nextUncounted(current.id) ? 'Next item' : single ? 'Next: what happened' : 'Done counting'}
            iconRight="arrow-right"
            onPress={saveCurrent}
          />
        ) : (
          <Button label="See results" iconRight="arrow-right" onPress={() => router.push('/stock-check/finish')} />
        )}
        {!single ? <Button label="Save and finish later" variant="link" onPress={() => router.back()} /> : null}
        <Button
          label={single ? 'Cancel' : 'Throw this count away'}
          variant="link"
          onPress={() => {
            if (!single) return setThrowing(true);
            cancelStockCheck();
            router.back();
          }}
        />
      </View>

      <ConfirmDialog
        visible={throwing}
        title="Throw this count away?"
        message={`The ${summary.counted} items you counted are forgotten. Your stock records stay as they are.`}
        cancelLabel="Keep counting"
        confirmLabel="Throw away"
        destructive
        onCancel={() => setThrowing(false)}
        onConfirm={() => {
          setThrowing(false);
          cancelStockCheck();
          router.back();
        }}
      />
    </SafeAreaView>
  );
}
