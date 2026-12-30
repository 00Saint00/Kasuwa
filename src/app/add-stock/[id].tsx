/**
 * Screens 12 / 12a / 12b — Add stock: how many cartons (or loose pieces), what you paid, and your selling price.
 * If you paid more or less per piece than last time, it says so. Ṣówóná never suggests a selling price.
 * Selling below what you paid shows a warning, but the owner decides.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GroupPrice } from '@/components/shop/GroupPrice';
import { ItemIcon } from '@/components/shop/ItemRow';
import {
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
  const { personId, role, managesStock, seesMoney } = useSession();
  const toast = useToast();
  const item = findItem(data, id);

  const perPack = item?.piecesPerPack ?? 1;
  const [unit, setUnit] = useState<Unit>(perPack > 1 ? 'packs' : 'pieces');
  const [count, setCount] = useState(1);
  const [costEach, setCostEach] = useState<Kobo | null>(seesMoney && item && item.lastCost > 0 ? item.lastCost * (perPack > 1 ? perPack : 1) : null);
  // The carton price a price per piece was worked out from, so rounding never changes what was really paid.
  const [cartonCost, setCartonCost] = useState<Kobo | null>(null);
  const [selling, setSelling] = useState<Kobo | null>(item && item.sellingPrice > 0 ? item.sellingPrice : null);

  const [packPrice, setPackPrice] = useState<Kobo | null>(item?.packPrice || null);

  const [groupSize, setGroupSize] = useState(item?.groupSize ?? 3);
  const [groupPrice, setGroupPrice] = useState<Kobo | null>(item?.groupPrice || null);

  if (!managesStock) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Add stock" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner and managers can add stock" />
      </SafeAreaView>
    );
  }
  if (!item) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Add stock" back />
        <EmptyState icon="stock" title="Product not found" />
      </SafeAreaView>
    );
  }

  const packWord = item.packWord;
  // What was paid, the price of a piece and the price of a carton are three separate prices the shop types itself:
  // none is worked out from another.
  const asksPackPrice = perPack > 1;
  const packLabel = `${packWord[0].toUpperCase()}${packWord.slice(1)}s`;
  const pieces = unit === 'packs' ? count * perPack : count;
  const totalCost = cartonCost !== null ? Math.round((cartonCost * count) / perPack) : (costEach ?? 0) * count;
  const costPiece = pieces > 0 ? Math.round(totalCost / pieces) : 0;
  // What it cost before is money: only for those who may see it.
  const compare = compareBuyingPrice({ lastCost: item.lastCost, newCost: costPiece, sellingPrice: item.sellingPrice });
  const below = selling && costPiece ? sellingBelowCost(selling, costPiece) : null;
  const ready = pieces > 0 && costEach !== null && costEach > 0 && selling !== null && selling > 0;

  const switchUnit = (next: Unit) => {
    if (next === unit) return;
    // Same stock, counted the other way: 1 carton of 24 becomes 24 pieces, at the same price per piece.
    setCount(next === 'pieces' ? count * perPack : Math.max(1, Math.round(count / perPack)));
    if (costEach !== null) setCostEach(next === 'pieces' ? Math.round(costEach / perPack) : (cartonCost ?? costEach * perPack));
    setCartonCost(next === 'pieces' ? costEach : null);
    setUnit(next);
  };

  const save = (price: Kobo, why?: string) => {
    addStock({ itemId: item.id, pieces, totalCost, sellingPrice: price, ...(asksPackPrice ? { packPrice: packPrice ?? 0 } : {}), groupSize, groupPrice: groupPrice ?? 0, byId: personId, why });
    toast.show(`${pieces} ${pieces === 1 ? 'piece' : 'pieces'} added`);
    // A new product goes back to the Stock tab, where it now shows; otherwise back to where Add stock was opened.
    if (isNew) router.dismissTo(role === 'owner' ? '/stock' : '/shelf');
    else router.back();
  };

  const onSave = () => {
    if (!ready || selling === null) return;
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
                { value: 'pieces', label: 'Pieces' },
              ]}
              value={unit}
              onChange={switchUnit}
            />
          ) : null}
        </Card>

        <NairaInput
          label={unit === 'packs' ? `What you paid for one ${packWord}` : 'What you paid for one piece'}
          helper={unit === 'packs' && costEach ? `${formatKobo(Math.round(costEach / perPack))} per piece` : 'Your buying price'}
          value={costEach}
          onChange={(v) => {
            setCostEach(v);
            setCartonCost(null);
          }}
          placeholder="0"
        />
        <NairaInput label="You sell one piece for" helper={item.sellingPrice > 0 ? `Now ${formatKobo(item.sellingPrice)}` : 'What a customer pays for one piece'} value={selling} onChange={setSelling} placeholder="0" />
        {asksPackPrice ? (
          <NairaInput
            label={`You sell a whole ${packWord} for (optional)`}
            helper={item.packPrice ? `Now ${formatKobo(item.packPrice)}` : `Any price you like. Leave it empty if you don't sell whole ${packWord}s.`}
            value={packPrice}
            onChange={setPackPrice}
            placeholder="0"
          />
        ) : null}
        {seesMoney && asksPackPrice && packPrice && costPiece && packPrice < costPiece * perPack ? (
          <StatusCard tone="red" title={`A ${packWord} costs you ${formatKobo(costPiece * perPack)}`} message={`At ${formatKobo(packPrice)} you would lose ${formatKobo(costPiece * perPack - packPrice)} on each one.`} />
        ) : null}

        <GroupPrice size={groupSize} price={groupPrice} costPiece={seesMoney ? costPiece : null} onSize={setGroupSize} onPrice={setGroupPrice} />

        {!seesMoney ? null : compare.kind === 'paid-more' ? (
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

    </SafeAreaView>
  );
}
