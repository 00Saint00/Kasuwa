/**
 * Screens 12 / 12a / 12b — Add stock: how many cartons (or loose pieces), what you paid, and your selling price.
 * If you paid more per piece than last time, Kasuwa offers a new selling price that keeps your mark-up.
 * Selling below what you paid shows a warning, but the owner decides.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ItemIcon } from '@/components/shop/ItemRow';
import {
  BottomSheet,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  NairaInput,
  NairaText,
  QuantityStepper,
  ScreenHeader,
  StatusCard,
  useToast,
} from '@/components/ui';
import { findItem, itemTitle } from '@/data/selectors';
import { useShop } from '@/data/store';
import { compareBuyingPrice, sellingBelowCost, type Kobo } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';

type Unit = 'packs' | 'pieces';

export default function AddStockScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  // Straight from New product: no prices yet.
  const isNew = fresh === '1';
  const { data, addStock } = useShop();
  const { personId } = useSession();
  const toast = useToast();
  const item = findItem(data, id);

  const perPack = item?.piecesPerPack ?? 1;
  const [unit, setUnit] = useState<Unit>(perPack > 1 ? 'packs' : 'pieces');
  const [count, setCount] = useState(1);
  const [costEach, setCostEach] = useState<Kobo | null>(item && item.lastCost > 0 ? item.lastCost * (perPack > 1 ? perPack : 1) : null);
  const [selling, setSelling] = useState<Kobo | null>(item && item.sellingPrice > 0 ? item.sellingPrice : null);
  const [asking, setAsking] = useState(false);
  const [askedAlready, setAskedAlready] = useState(false);

  if (!item) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Add stock" back />
        <EmptyState icon="stock" title="Product not found" />
      </SafeAreaView>
    );
  }

  const packWord = item.packWord;
  const packLabel = `${packWord[0].toUpperCase()}${packWord.slice(1)}s`;
  const pieces = unit === 'packs' ? count * perPack : count;
  const totalCost = (costEach ?? 0) * count;
  const costPiece = pieces > 0 ? Math.round(totalCost / pieces) : 0;
  const compare = compareBuyingPrice({ lastCost: item.lastCost, newCost: costPiece, sellingPrice: item.sellingPrice });
  const below = selling && costPiece ? sellingBelowCost(selling, costPiece) : null;
  const ready = pieces > 0 && costEach !== null && costEach > 0 && selling !== null && selling > 0;

  const switchUnit = (next: Unit) => {
    if (next === unit) return;
    // Keep the same price per piece when switching between cartons and loose pieces.
    if (costEach !== null) setCostEach(next === 'pieces' ? Math.round(costEach / perPack) : costEach * perPack);
    setUnit(next);
  };

  const save = (price: Kobo, why?: string) => {
    addStock({ itemId: item.id, pieces, totalCost, sellingPrice: price, byId: personId, why });
    toast.show(`${pieces} ${pieces === 1 ? 'piece' : 'pieces'} added`);
    // A new product goes back to the Stock tab, where it now shows; otherwise back to where Add stock was opened.
    if (isNew) router.dismissTo('/stock');
    else router.back();
  };

  const onSave = () => {
    if (!ready || selling === null) return;
    if (compare.kind === 'paid-more' && selling === item.sellingPrice && !askedAlready) {
      setAsking(true);
      return;
    }
    save(selling, selling !== item.sellingPrice && item.sellingPrice > 0 ? `Changed when adding stock (cost ${formatKobo(costPiece)} a piece)` : undefined);
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title={isNew ? 'First stock' : 'Add stock'} subtitle={isNew ? 'Step 2 of 2' : undefined} back />

        <Card>
          <View className="flex-row items-center gap-3">
            <ItemIcon />
            <View className="flex-1">
              <Text className="font-label text-label text-ink">{itemTitle(data, item)}</Text>
              <Text className="font-body text-small text-ink-muted">
                {perPack > 1 ? `${packLabel.slice(0, -1)} of ${perPack} pieces` : `Sold by the ${packWord}`} · {item.pieces} left
              </Text>
            </View>
            {!isNew ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Change product" onPress={() => router.back()} className="min-h-tap justify-center">
                <Text className="font-label text-label text-green-ink">Change</Text>
              </Pressable>
            ) : null}
          </View>
        </Card>

        <Card title={unit === 'packs' ? `How many ${packWord}s?` : 'How many pieces?'}>
          <View className="flex-row items-center justify-between gap-3">
            <QuantityStepper value={count} onChange={setCount} min={1} label={unit === 'packs' ? `How many ${packWord}s` : 'How many pieces'} />
            {unit === 'packs' ? <Text className="font-label text-label text-green-ink">= {pieces} pieces</Text> : null}
          </View>
          {perPack > 1 ? (
            <ChipGroup
              label="Counting in"
              options={[
                { value: 'packs', label: packLabel },
                { value: 'pieces', label: 'Loose pieces' },
              ]}
              value={unit}
              onChange={switchUnit}
            />
          ) : null}
        </Card>

        <NairaInput
          label={unit === 'packs' ? `Cost per ${packWord}` : 'Cost per piece'}
          helper={unit === 'packs' && costEach ? `${formatKobo(Math.round(costEach / perPack))} per piece` : 'What you paid'}
          value={costEach}
          onChange={setCostEach}
          placeholder="0"
        />
        <NairaInput label="Selling price per piece" helper={item.sellingPrice > 0 ? `Now ${formatKobo(item.sellingPrice)}` : 'What a customer pays for one piece'} value={selling} onChange={setSelling} placeholder="0" />

        {compare.kind === 'paid-more' ? (
          <StatusCard
            tone="amber"
            title={`You paid more this time: ${formatKobo(compare.from)} → ${formatKobo(compare.to)} a piece`}
            message={`At ${formatKobo(selling ?? item.sellingPrice)} you make ${formatKobo(Math.max((selling ?? item.sellingPrice) - compare.to, 0))} a piece.`}
          />
        ) : compare.kind === 'cheaper' ? (
          <StatusCard tone="green" title={`Cheaper this time: ${formatKobo(compare.from)} → ${formatKobo(compare.to)} a piece`} />
        ) : null}

        <View className="flex-row items-center justify-between">
          <Text className="font-body text-body text-ink-muted">Money spent on this stock</Text>
          <NairaText amount={totalCost} size="label" />
        </View>

        {below?.below ? (
          <StatusCard
            tone="red"
            title={`Selling at ${formatKobo(selling ?? 0)} is below the ${formatKobo(costPiece)} cost`}
            message={`You would lose ${formatKobo(below.lossPerPiece)} on every piece.`}
          />
        ) : null}

        <Button label={`Save ${pieces} ${pieces === 1 ? 'piece' : 'pieces'}`} icon="check-circle" disabled={!ready} onPress={onSave} />
      </ScrollView>

      {compare.kind === 'paid-more' ? (
        <BottomSheet visible={asking} onClose={() => setAsking(false)} title="You paid more this time">
          <Text className="font-label text-label text-amber-ink">
            {formatKobo(compare.from)} → {formatKobo(compare.to)} a piece now
          </Text>
          <Text className="font-body text-body text-ink-muted">
            At {formatKobo(item.sellingPrice)} you now make only {formatKobo(Math.max(compare.marginNow, 0))} a piece.
          </Text>
          <Text className="font-label text-label text-ink">Change selling price to {formatKobo(compare.suggestedPrice)}?</Text>
          <Button
            label={`Yes, change to ${formatKobo(compare.suggestedPrice)}`}
            onPress={() => {
              setAsking(false);
              save(compare.suggestedPrice, `Cost went up (${formatKobo(compare.from)} → ${formatKobo(compare.to)})`);
            }}
          />
          <Button
            label="Choose my own price"
            variant="secondary"
            onPress={() => {
              setAsking(false);
              setAskedAlready(true);
            }}
          />
          <Button
            label={`Keep ${formatKobo(item.sellingPrice)}`}
            variant="link"
            onPress={() => {
              setAsking(false);
              save(item.sellingPrice);
            }}
          />
        </BottomSheet>
      ) : null}
    </SafeAreaView>
  );
}
