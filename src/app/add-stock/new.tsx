/**
 * Screen 13 — New product. Only what is needed to count it: its name, its family, how it comes and when to warn.
 * Next is Add stock, for the price and how many were bought. Products already in stock show as you type, so the
 * same product isn't added twice.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Chip, ChipGroup, Icon, QuantityStepper, ScreenHeader, StatusCard, TextField } from '@/components/ui';
import { PACK_WORD_OPTIONS } from '@/data/labels';
import { findItem, itemTitle } from '@/data/selectors';
import { useShop } from '@/data/store';
import { checkNewProduct, guessFamily, similarProducts, type PackWord } from '@/domain';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

/** Usual pieces in each kind of pack, as a starting point the owner changes. */
const USUAL_PIECES: Record<PackWord, number> = { carton: 24, pack: 12, crate: 12, bag: 1, piece: 1 };

export default function NewProductScreen() {
  const params = useLocalSearchParams<{ name?: string }>();
  const { data, addProduct } = useShop();
  const { role } = useSession();

  const [name, setName] = useState(params.name ?? '');
  const [familyId, setFamilyId] = useState<string | null>(() => guessFamily(params.name ?? '', data.families)?.id ?? null);
  const [pickedFamily, setPickedFamily] = useState(false);
  const [newFamily, setNewFamily] = useState<string | null>(null);
  const [packWord, setPackWord] = useState<PackWord>('carton');
  const [piecesPerPack, setPiecesPerPack] = useState(USUAL_PIECES.carton);
  const [warnAt, setWarnAt] = useState(data.shop.defaultLowStock);

  if (role !== 'owner') {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="New product" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner can add products" />
      </SafeAreaView>
    );
  }

  const check = checkNewProduct({ name, familyId, newFamily: newFamily ?? undefined, packWord, piecesPerPack }, data);
  const similar = name.trim().length >= 2 ? similarProducts(name, data.items, (i) => itemTitle(data, i)) : [];
  const dupe = check.duplicateOf ? findItem(data, check.duplicateOf) : undefined;
  const single = packWord === 'piece' || packWord === 'bag';

  const onName = (t: string) => {
    setName(t);
    // Until the owner picks a family themselves, guess it from the name ("Indomie Chicken" → Indomie).
    if (!pickedFamily && newFamily === null) setFamilyId(guessFamily(t, data.families)?.id ?? null);
  };

  const onPack = (p: PackWord) => {
    setPackWord(p);
    setPiecesPerPack(USUAL_PIECES[p]);
  };

  const save = () => {
    if (!check.ok) return;
    const item = addProduct({
      familyId: familyId ?? check.existingFamilyId ?? null,
      newFamily: newFamily ?? undefined,
      name: check.variantName,
      packWord,
      piecesPerPack: packWord === 'piece' ? 1 : piecesPerPack,
      lowStockLevel: warnAt,
    });
    router.replace({ pathname: '/add-stock/[id]', params: { id: item.id, fresh: '1' } });
  };

  const hint =
    check.problem === 'no-name'
      ? 'Type the product name.'
      : check.problem === 'no-family'
        ? 'Choose which family it belongs to.'
        : check.problem === 'already-in-stock'
          ? 'This product is already in your stock.'
          : 'Next you add the price and how many you bought.';

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="New product" back />

        <View className="gap-2">
          <TextField
            label="Product name"
            helper="Put the size in the name, like the shelf label: Semovita 2kg"
            value={name}
            onChangeText={onName}
            placeholder="For example: Golden Penny Semovita 2kg"
            autoCapitalize="words"
            autoFocus
          />
          {similar.length && !dupe ? (
            <View className="gap-1.5">
              <Text className="font-body text-small text-ink-muted">Already in your stock:</Text>
              {similar.map((i) => (
                <Pressable
                  key={i.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${itemTitle(data, i)} is already in your stock. Add stock to it`}
                  onPress={() => router.replace({ pathname: '/add-stock/[id]', params: { id: i.id } })}
                  className="min-h-tap flex-row items-center gap-2 rounded-card border border-paper-line bg-paper-card px-card active:bg-paper-sunk">
                  <Text className="flex-1 font-body-semibold text-body text-ink">{itemTitle(data, i)}</Text>
                  <Text className="font-label text-small text-green-ink">Add stock to it</Text>
                  <Icon name="chevron-right" size={18} color={colors.green.ink} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {dupe ? (
          <StatusCard
            tone="amber"
            title={`${itemTitle(data, dupe)} is already in your stock`}
            message="Add stock to it instead of making a second one."
            onPress={() => router.replace({ pathname: '/add-stock/[id]', params: { id: dupe.id } })}
          />
        ) : null}

        <View className="gap-2">
          <Text className="font-label text-label text-ink">Which family?</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Which family?" className="flex-row flex-wrap gap-2">
            {data.families.map((f) => (
              <Chip
                key={f.id}
                label={f.name}
                selected={newFamily === null && familyId === f.id}
                onPress={() => {
                  setFamilyId(f.id);
                  setNewFamily(null);
                  setPickedFamily(true);
                }}
              />
            ))}
            <Chip
              label="New family"
              icon="plus"
              selected={newFamily !== null}
              onPress={() => {
                setNewFamily('');
                setFamilyId(null);
                setPickedFamily(true);
              }}
            />
          </View>
          {newFamily !== null ? (
            <TextField
              label="Family name"
              helper="The brand or kind, e.g. Golden Penny, Dangote, Rice"
              value={newFamily}
              onChangeText={setNewFamily}
              autoCapitalize="words"
              error={check.existingFamilyId ? 'You already have this family. It will be used.' : undefined}
            />
          ) : null}
          {familyId || newFamily ? (
            <Text className="font-body text-small text-ink-muted">Saved as: {check.variantName || '…'}</Text>
          ) : null}
        </View>

        <View className="gap-2">
          <Text className="font-label text-label text-ink">How does it come?</Text>
          <ChipGroup label="How does it come?" options={PACK_WORD_OPTIONS} value={packWord} onChange={onPack} />
        </View>

        {!single ? (
          <View className="gap-2">
            <Text className="font-label text-label text-ink">Pieces in one {packWord}</Text>
            <View className="flex-row items-center gap-3">
              <QuantityStepper value={piecesPerPack} onChange={setPiecesPerPack} min={1} label={`Pieces in one ${packWord}`} />
              <Text className="flex-1 font-body text-small text-ink-muted">
                1 {packWord} = {piecesPerPack} {piecesPerPack === 1 ? 'piece' : 'pieces'}
              </Text>
            </View>
            <Text className="font-body text-small text-ink-muted">You sell by the piece. Kasuwa counts cartons into pieces for you.</Text>
          </View>
        ) : packWord === 'bag' ? (
          <View className="gap-2">
            <Text className="font-label text-label text-ink">Pieces in one bag</Text>
            <View className="flex-row items-center gap-3">
              <QuantityStepper value={piecesPerPack} onChange={setPiecesPerPack} min={1} label="Pieces in one bag" />
              <Text className="flex-1 font-body text-small text-ink-muted">Leave at 1 if you sell the whole bag.</Text>
            </View>
          </View>
        ) : null}

        <View className="gap-2">
          <Text className="font-label text-label text-ink">Warn me when only this many pieces are left</Text>
          <QuantityStepper value={warnAt} onChange={setWarnAt} min={0} label="Warn me when this many pieces are left" />
        </View>
      </ScrollView>

      <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label="Save product" icon="check-circle" disabled={!check.ok} onPress={save} />
        <Text className="text-center font-body text-small text-ink-muted">{hint}</Text>
      </View>
    </SafeAreaView>
  );
}
