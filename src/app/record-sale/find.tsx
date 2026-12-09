/** Screen 15 — Record sale: find. Search the shop's own stock, tap + to add. Works for owner and staff. */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FamilyHeader, ItemIcon } from '@/components/shop/ItemRow';
import { Button, Chip, EmptyState, Icon, ScreenHeader, SearchField } from '@/components/ui';
import { frequentItems, itemTitle, levelOf } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { useSession } from '@/lib/session';
import { saleTotal } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { colors } from '@/theme';

export default function FindItemScreen() {
  const { data, cart, addToCart } = useShop();
  // Staff see In stock / Running low / Out, not the exact number, so stock counts stay blind.
  const owner = useSession().role === 'owner';
  const now = useNow();
  const [query, setQuery] = useState('');

  const frequent = useMemo(() => frequentItems(data, now), [data, now]);
  const inCart = (id: string) => cart.find((l) => l.itemId === id)?.qty ?? 0;
  const cartCount = cart.reduce((t, l) => t + l.qty, 0);

  const q = query.trim().toLowerCase();
  const groups = data.families
    .map((f) => ({ family: f, items: data.items.filter((i) => i.familyId === f.id && (!q || itemTitle(data, i).toLowerCase().includes(q))) }))
    .filter((g) => g.items.length > 0);

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <View className="gap-3 px-gutter pt-3">
        <View className="flex-row items-center gap-3">
          <View className="flex-1">
            <ScreenHeader title="Record sale" back />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Cart, ${cartCount} pieces`}
            disabled={cart.length === 0}
            onPress={() => router.push('/record-sale/cart')}
            className="min-h-tap flex-row items-center gap-1 rounded-sm bg-amber-tint px-3 active:bg-amber-line">
            <Icon name="cart" size={20} color={colors.amber.ink} />
            <Text className="font-label text-label text-amber-ink">{cartCount}</Text>
          </Pressable>
        </View>
        <SearchField value={query} onChangeText={setQuery} placeholder="Type a few letters, e.g. indo" label="Search your stock" />
      </View>

      <ScrollView contentContainerClassName="gap-2 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        {!q && frequent.length ? (
          <View className="gap-2">
            <Text className="font-label text-label text-ink">Frequently sold</Text>
            <View className="flex-row flex-wrap gap-2">
              {frequent.map((i) => (
                <Chip key={i.id} role="button" label={itemTitle(data, i)} icon="plus" onPress={() => addToCart(i.id)} />
              ))}
            </View>
          </View>
        ) : null}

        {groups.length === 0 ? (
          <EmptyState icon="search" title={`Nothing matches “${query.trim()}”`} message="Check the spelling. Only items in your stock show here." />
        ) : (
          groups.map((g) => (
            <View key={g.family.id} className="gap-2">
              <FamilyHeader name={g.family.name} count={g.items.length} />
              {g.items.map((i) => {
                const out = levelOf(i) === 'out';
                const qty = inCart(i.id);
                return (
                  <View
                    key={i.id}
                    className={`min-h-14 flex-row items-center gap-3 rounded-card border border-paper-line px-3 py-2 ${out ? 'bg-paper-sunk' : 'bg-paper-card'}`}>
                    <ItemIcon dim={out} />
                    <View className="flex-1">
                      <Text className={`font-body-semibold text-body ${out ? 'text-ink-muted' : 'text-ink'}`} numberOfLines={1}>
                        {i.name}
                      </Text>
                      <Text className={`font-body text-small ${out ? 'text-red-ink' : levelOf(i) === 'low' ? 'text-amber-ink' : 'text-ink-muted'}`}>
                        {formatKobo(i.sellingPrice)} each ·{' '}
                        {out
                          ? owner
                            ? '0 left · Out of stock'
                            : 'Out of stock'
                          : owner
                            ? `${i.pieces} left${levelOf(i) === 'low' ? ' · Low' : ''}`
                            : levelOf(i) === 'low'
                              ? 'Running low'
                              : 'In stock'}
                        {qty ? ` · ${qty} in cart` : ''}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={out ? `${itemTitle(data, i)} is out of stock` : `Add ${itemTitle(data, i)}`}
                      accessibilityState={{ disabled: out }}
                      disabled={out}
                      onPress={() => addToCart(i.id)}
                      className={`h-tap w-tap items-center justify-center rounded-sm ${out ? 'bg-paper-line' : 'bg-green active:bg-green-pressed'}`}>
                      <Icon name="plus" size={24} color={out ? colors.ink.disabled : colors.white} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>

      {cart.length ? (
        <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
          <Button
            label={`View cart · ${cart.length} ${cart.length === 1 ? 'item' : 'items'} · ${formatKobo(saleTotal(cart))}`}
            iconRight="arrow-right"
            onPress={() => router.push('/record-sale/cart')}
          />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
