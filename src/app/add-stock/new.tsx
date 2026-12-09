/**
 * Screen 13 — New product. Only what is needed to count it: its name, its family, how it comes and when to warn.
 * Next is Add stock, for the price and how many were bought. Products already in stock show as you type, so the
 * same product isn't added twice.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomSheet, Button, ChipGroup, Icon, QuantityStepper, ScreenHeader, SearchField, StatusCard, TextField } from '@/components/ui';
import { PACK_WORD_OPTIONS } from '@/data/labels';
import { findItem, itemTitle } from '@/data/selectors';
import { useShop } from '@/data/store';
import { checkNewProduct, matchNames, normaliseName, OTHER_FAMILY, sameName, similarProducts, suggestFamily, type PackWord } from '@/domain';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

/** Usual pieces in each kind of pack, as a starting point the owner changes. */
const USUAL_PIECES: Record<PackWord, number> = { carton: 24, pack: 12, crate: 12, bag: 1, piece: 1 };

export default function NewProductScreen() {
  const params = useLocalSearchParams<{ name?: string }>();
  const { data, addProduct } = useShop();
  const { role } = useSession();

  const [name, setName] = useState(params.name ?? '');
  /** 'auto' follows the guess from the name until the owner picks a family themselves. */
  const [choice, setChoice] = useState<FamilyChoice>({ kind: 'auto' });
  const [familyOpen, setFamilyOpen] = useState(false);
  const [familySearch, setFamilySearch] = useState('');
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

  const guess = choice.kind === 'auto' ? suggestFamily(name, data.families, data.items) : undefined;
  const familyId = choice.kind === 'existing' ? choice.id : guess?.kind === 'existing' ? guess.family.id : null;
  const newFamily = choice.kind === 'new' ? choice.name : guess?.kind === 'new' ? guess.name : undefined;
  const check = checkNewProduct({ name, familyId, newFamily, packWord, piecesPerPack }, data);
  const familyName = familyId
    ? data.families.find((f) => f.id === familyId)?.name
    : newFamily
      ? check.existingFamilyId
        ? data.families.find((f) => f.id === check.existingFamilyId)?.name
        : newFamily
      : undefined;
  const isNewFamily = !!newFamily && !check.existingFamilyId;
  const familyNote =
    choice.kind === 'auto' && guess
      ? guess.kind === 'new'
        ? 'A new family, from the first word of the name. Tap to change.'
        : guess.how === 'products'
          ? 'Guessed from products like it. Tap to change.'
          : 'Guessed from the name. Tap to change.'
      : !familyName
        ? 'No family: it will be saved under Other. Tap to choose one.'
        : undefined;

  // Families in the dropdown: A to Z, or the closest matches while searching.
  const sorted = [...data.families].sort((a, b) => a.name.localeCompare(b.name));
  const shown = familySearch.trim() ? matchNames(familySearch, sorted, (f) => f.name, 50) : sorted;
  const typedNew = familySearch.trim();
  const canMakeNew = typedNew.length >= 2 && !data.families.some((f) => sameName(f.name, typedNew));
  const countIn = (id: string) => data.items.filter((i) => i.familyId === id).length;
  const pick = (c: FamilyChoice) => {
    setChoice(c);
    setFamilyOpen(false);
    setFamilySearch('');
  };
  const similar = name.trim().length >= 2 ? similarProducts(name, data.items, (i) => itemTitle(data, i)) : [];
  const dupe = check.duplicateOf ? findItem(data, check.duplicateOf) : undefined;
  const single = packWord === 'piece' || packWord === 'bag';

  const onName = (t: string) => setName(t);

  const onPack = (p: PackWord) => {
    setPackWord(p);
    setPiecesPerPack(USUAL_PIECES[p]);
  };

  const save = () => {
    if (!check.ok) return;
    const item = addProduct({
      familyId: familyId ?? check.existingFamilyId ?? null,
      newFamily,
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Which family? ${familyName ?? `None, saved under ${OTHER_FAMILY}`}${isNewFamily ? ', new family' : ''}. Tap to change`}
            onPress={() => setFamilyOpen(true)}
            className="min-h-button flex-row items-center gap-2 rounded-field border border-paper-line bg-paper-card px-4 active:bg-paper-sunk">
            <Text className={`flex-1 font-body-semibold text-body ${familyName ? 'text-ink' : 'text-ink-muted'}`}>
              {familyName ?? OTHER_FAMILY}
            </Text>
            {isNewFamily ? <Text className="font-label text-small text-green-ink">New</Text> : null}
            <Icon name="chevron-down" size={20} color={colors.ink.muted} />
          </Pressable>
          {familyNote ? <Text className="font-body text-small text-ink-muted">{familyNote}</Text> : null}
          {name.trim() ? (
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

      <BottomSheet
        visible={familyOpen}
        onClose={() => {
          setFamilyOpen(false);
          setFamilySearch('');
        }}
        title="Which family?"
        aside={`${data.families.length} families`}>
        <SearchField value={familySearch} onChangeText={setFamilySearch} placeholder="Search or type a new family" label="Search families" />
        <ScrollView style={{ maxHeight: 340 }} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-1.5">
          {canMakeNew ? (
            <FamilyRow icon="plus" label={`Make new family: ${typedNew}`} onPress={() => pick({ kind: 'new', name: typedNew })} />
          ) : null}
          {shown.map((f) => (
            <FamilyRow
              key={f.id}
              label={f.name}
              aside={`${countIn(f.id)} ${countIn(f.id) === 1 ? 'item' : 'items'}`}
              selected={familyId === f.id || (!!familyName && normaliseName(familyName) === normaliseName(f.name))}
              onPress={() => pick({ kind: 'existing', id: f.id })}
            />
          ))}
          {!shown.length && !canMakeNew ? (
            <Text className="py-2 font-body text-small text-ink-muted">No family called that. Type at least 2 letters to make one.</Text>
          ) : null}
          {!data.families.some((f) => sameName(f.name, OTHER_FAMILY)) ? (
            <FamilyRow label={`No family (save under ${OTHER_FAMILY})`} selected={!familyName} onPress={() => pick({ kind: 'none' })} />
          ) : null}
        </ScrollView>
      </BottomSheet>
    </SafeAreaView>
  );
}

type FamilyChoice = { kind: 'auto' } | { kind: 'existing'; id: string } | { kind: 'new'; name: string } | { kind: 'none' };

function FamilyRow({
  label,
  aside,
  selected,
  icon,
  onPress,
}: {
  label: string;
  aside?: string;
  selected?: boolean;
  icon?: 'plus';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={aside ? `${label}, ${aside}` : label}
      onPress={onPress}
      className={`min-h-tap flex-row items-center gap-2 rounded-card border px-card ${
        selected ? 'border-green bg-green-tint' : 'border-paper-line bg-paper-card'
      } active:bg-paper-sunk`}>
      {icon ? <Icon name={icon} size={18} color={colors.green.ink} /> : null}
      <Text className={`flex-1 font-body-semibold text-body ${icon ? 'text-green-ink' : 'text-ink'}`}>{label}</Text>
      {aside ? <Text className="font-body text-small text-ink-muted">{aside}</Text> : null}
      {selected ? <Icon name="check" size={18} color={colors.green.ink} /> : null}
    </Pressable>
  );
}
