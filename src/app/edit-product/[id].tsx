/**
 * Edit product (owner and managers). Only the owner corrects a buying price. With `part=prices` it shows only the prices: what a customer pays and what you paid.
 * A new selling price goes into the product's price history. Changing how many pieces are in a carton never
 * changes the pieces on the shelf.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FamilyRow } from '@/components/shop/FamilyRow';
import { GroupPrice } from '@/components/shop/GroupPrice';
import {
  BottomSheet,
  Button,
  ChipGroup,
  Icon,
  NairaInput,
  QuantityStepper,
  ScreenHeader,
  SearchField,
  StatusCard,
  TextField,
  useToast,
} from '@/components/ui';
import { PACK_WORD_OPTIONS } from '@/data/labels';
import { findItem, itemTitle } from '@/data/selectors';
import { useShop } from '@/data/store';
import { checkProductEdit, matchNames, type PackWord } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

export default function EditProductScreen() {
  const { id, part } = useLocalSearchParams<{ id: string; part?: string }>();
  const { data, updateItem } = useShop();
  const { role, managesStock, seesMoney, personId } = useSession();
  const toast = useToast();
  const item = findItem(data, id);
  const pricesOnly = part === 'prices';

  const [name, setName] = useState(item?.name ?? '');
  const [familyId, setFamilyId] = useState(item?.familyId ?? '');
  const [familyOpen, setFamilyOpen] = useState(false);
  const [familySearch, setFamilySearch] = useState('');
  const [packWord, setPackWord] = useState<PackWord>((item?.packWord as PackWord) ?? 'carton');
  const [piecesPerPack, setPiecesPerPack] = useState(item?.piecesPerPack ?? 1);
  const [warnAt, setWarnAt] = useState(item?.lowStockLevel ?? 0);
  const [selling, setSelling] = useState<number | null>(item?.sellingPrice ?? null);
  const [packPrice, setPackPrice] = useState<number | null>(item?.packPrice || null);
  const [groupSize, setGroupSize] = useState(item?.groupSize ?? 3);
  const [groupPrice, setGroupPrice] = useState<number | null>(item?.groupPrice || null);
  const [buying, setBuying] = useState<number | null>(item?.avgCost ?? null);
  const [why, setWhy] = useState('');

  const title = pricesOnly ? 'Edit prices' : 'Edit product';

  if (!managesStock || !item) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title={title} back />
        <StatusCard
          tone="grey"
          icon={item ? 'lock' : 'stock'}
          title={item ? 'Only the owner and managers can change products' : 'Product not found'}
          className="mt-4"
        />
      </SafeAreaView>
    );
  }

  const single = packWord === 'piece';
  const pieces = single ? 1 : piecesPerPack;
  const check = checkProductEdit(item.id, { name, familyId, piecesPerPack: pieces }, data);
  const dupe = check.duplicateOf ? findItem(data, check.duplicateOf) : undefined;
  const familyName = data.families.find((f) => f.id === familyId)?.name ?? '';
  const priceOk = selling !== null && selling > 0;
  const profit = selling !== null && buying !== null ? selling - buying : null;
  const sellingChanged = selling !== item.sellingPrice;
  const ok = check.ok && priceOk;

  const shownFamilies = familySearch.trim()
    ? matchNames(familySearch, data.families, (f) => f.name, 50)
    : [...data.families].sort((a, b) => a.name.localeCompare(b.name));
  const countIn = (fid: string) => data.items.filter((i) => i.familyId === fid).length;

  const save = () => {
    if (!ok || selling === null) return;
    updateItem(
      item.id,
      {
        ...(pricesOnly
          ? {}
          : { name: check.variantName, familyId, packWord, piecesPerPack: pieces, lowStockLevel: warnAt }),
        sellingPrice: selling,
        packPrice: pieces > 1 ? (packPrice ?? 0) : 0,
        groupSize,
        groupPrice: groupPrice ?? 0,
        ...(role === 'owner' && buying !== null && buying !== item.avgCost ? { avgCost: buying } : {}),
        why: sellingChanged ? why : undefined,
      },
      personId,
    );
    toast.show(pricesOnly ? 'Prices saved' : 'Product saved');
    router.back();
  };

  const hint = !check.ok
    ? check.problem === 'no-name'
      ? 'Type a name for the product.'
      : check.problem === 'already-in-stock'
        ? 'Another product in this family has that name.'
        : 'A pack needs at least 1 piece.'
    : !priceOk
      ? 'Type the selling price.'
      : 'Stock on the shelf stays the same.';

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-5 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title={title} back />
        <Text className="font-body-semibold text-body text-ink-muted">{itemTitle(data, item)}</Text>

        {!pricesOnly ? (
          <>
            <TextField label="Product name" value={name} onChangeText={setName} placeholder="For example: Chicken 70g" autoCapitalize="words" />
            {dupe ? (
              <StatusCard tone="amber" title={`${itemTitle(data, dupe)} is already in your stock`} message="Choose a different name or family." />
            ) : null}

            <View className="gap-2">
              <Text className="font-label text-label text-ink">Which family?</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Which family? ${familyName}. Tap to change`}
                onPress={() => setFamilyOpen(true)}
                className="min-h-button flex-row items-center gap-2 rounded-field border border-paper-line bg-paper-card px-4 active:bg-paper-sunk">
                <Text className="flex-1 font-body-semibold text-body text-ink">{familyName}</Text>
                <Icon name="chevron-down" size={20} color={colors.ink.muted} />
              </Pressable>
            </View>

            <View className="gap-2">
              <Text className="font-label text-label text-ink">How does it come?</Text>
              <ChipGroup label="How does it come?" options={PACK_WORD_OPTIONS} value={packWord} onChange={setPackWord} />
            </View>

            {!single ? (
              <View className="gap-2">
                <Text className="font-label text-label text-ink">Pieces in one {packWord}</Text>
                <QuantityStepper value={piecesPerPack} onChange={setPiecesPerPack} min={1} label={`Pieces in one ${packWord}`} />
              </View>
            ) : null}

            <View className="gap-2">
              <Text className="font-label text-label text-ink">Warn me when only this many pieces are left</Text>
              <QuantityStepper value={warnAt} onChange={setWarnAt} min={0} label="Warn me when this many pieces are left" />
            </View>
          </>
        ) : null}

        <NairaInput
          label="You sell one piece for"
          helper={`Now ${formatKobo(item.sellingPrice)}`}
          value={selling}
          onChange={setSelling}
          placeholder="0"
        />
        {pieces > 1 ? (
          <NairaInput
            label={`You sell a whole ${packWord} for (optional)`}
            helper={`Any price you like. Leave it empty if you don't sell whole ${packWord}s.`}
            value={packPrice}
            onChange={setPackPrice}
            placeholder="0"
          />
        ) : null}
        {seesMoney && pieces > 1 && packPrice && buying && packPrice < buying * pieces ? (
          <StatusCard tone="red" title={`A ${packWord} costs you ${formatKobo(buying * pieces)}`} message={`At ${formatKobo(packPrice)} you would lose ${formatKobo(buying * pieces - packPrice)} on each one.`} />
        ) : null}
        <GroupPrice size={groupSize} price={groupPrice} costPiece={seesMoney ? buying : null} onSize={setGroupSize} onPrice={setGroupPrice} />
        {sellingChanged && priceOk ? (
          <TextField label="Why the change? (optional)" value={why} onChangeText={setWhy} placeholder="For example: Market price went up" />
        ) : null}
        {role === 'owner' ? (
          <NairaInput
            label="Buying price per piece"
            helper="Only change this to fix a mistake. Add stock sets it when you buy."
            value={buying}
            onChange={setBuying}
            placeholder="0"
          />
        ) : null}
        {seesMoney && profit !== null && priceOk ? (
          <Text className={`font-body-semibold text-body ${profit < 0 ? 'text-red' : 'text-green-ink'}`}>
            {profit < 0 ? `You lose ${formatKobo(-profit)} on each piece` : `You make ${formatKobo(profit)} on each piece`}
          </Text>
        ) : null}
      </ScrollView>

      <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={pricesOnly ? 'Save prices' : 'Save changes'} icon="check-circle" disabled={!ok} onPress={save} />
        <Text className="text-center font-body text-small text-ink-muted">{hint}</Text>
      </View>

      <BottomSheet
        visible={familyOpen}
        onClose={() => {
          setFamilyOpen(false);
          setFamilySearch('');
        }}
        title="Which family?"
        aside={`${data.families.length} families`}>
        <SearchField value={familySearch} onChangeText={setFamilySearch} placeholder="Search families" label="Search families" />
        <ScrollView style={{ maxHeight: 340 }} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-1.5">
          {shownFamilies.map((f) => (
            <FamilyRow
              key={f.id}
              label={f.name}
              aside={`${countIn(f.id)} ${countIn(f.id) === 1 ? 'item' : 'items'}`}
              selected={familyId === f.id}
              onPress={() => {
                setFamilyId(f.id);
                setFamilyOpen(false);
                setFamilySearch('');
              }}
            />
          ))}
          {!shownFamilies.length ? <Text className="py-2 font-body text-small text-ink-muted">No family called that.</Text> : null}
        </ScrollView>
      </BottomSheet>
    </SafeAreaView>
  );
}
