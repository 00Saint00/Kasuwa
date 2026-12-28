/** Screen 11 — Add stock: find the product you are adding stock to. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FamilyHeader, ItemIcon } from '@/components/shop/ItemRow';
import { Button, EmptyState, Icon, ScreenHeader, SearchField, StatusCard } from '@/components/ui';
import { itemTitle } from '@/data/selectors';
import { useShop } from '@/data/store';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

export default function AddStockFindScreen() {
  const { data } = useShop();
  const { managesStock } = useSession();
  const [query, setQuery] = useState('');

  if (!managesStock) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Add stock" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner and managers can add stock" />
      </SafeAreaView>
    );
  }

  const q = query.trim().toLowerCase();
  const groups = data.families
    .map((f) => ({ family: f, items: data.items.filter((i) => i.familyId === f.id && (!q || itemTitle(data, i).toLowerCase().includes(q))) }))
    .filter((g) => g.items.length > 0);

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Add stock" back />
        <SearchField value={query} onChangeText={setQuery} placeholder="Search your stock" label="Search your stock" autoFocus />
        <Text className="font-body text-small text-ink-muted">Tap the product you are adding stock to.</Text>

        {groups.length === 0 ? (
          <EmptyState icon="search" title={`Nothing matches "${query}"`} message="Check the spelling, or add it as a new product." />
        ) : (
          groups.map(({ family, items }) => (
            <View key={family.id} className="gap-2">
              <FamilyHeader name={family.name} count={items.length} />
              {items.map((i) => (
                <Pressable
                  key={i.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${itemTitle(data, i)}, ${i.packWord} of ${i.piecesPerPack} pieces, ${i.pieces} left`}
                  onPress={() => router.push({ pathname: '/add-stock/[id]', params: { id: i.id } })}
                  className="min-h-tap flex-row items-center gap-3 rounded-card border border-paper-line bg-paper-card p-card active:bg-paper-sunk">
                  <ItemIcon />
                  <View className="flex-1">
                    <Text className="font-label text-label text-ink">{i.name}</Text>
                    <Text className="font-body text-small text-ink-muted">
                      {i.piecesPerPack > 1 ? `${i.packWord[0].toUpperCase()}${i.packWord.slice(1)} of ${i.piecesPerPack} pieces` : `Sold by the ${i.packWord}`}
                    </Text>
                  </View>
                  <Text className="font-body-semibold text-small text-ink-muted">{i.pieces} left</Text>
                  <Icon name="chevron-right" size={20} color={colors.ink.muted} />
                </Pressable>
              ))}
            </View>
          ))
        )}

        <Button label="Not in the list? Add new product" variant="secondary" icon="plus" onPress={() => router.push({ pathname: '/add-stock/new', params: { name: query.trim() } })} />
        <Text className="text-center font-body text-small text-ink-muted">
          Tip: type the carton price once. Ṣówóná works out the price per piece.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
