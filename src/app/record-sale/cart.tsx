/**
 * Screen 16 — Cart and confirm. Quantities, price changes with a reason (51–53), how they paid
 * including split (39, 50), and the Confirm button that only works when the money adds up.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, Icon, NairaText, QuantityStepper, ScreenHeader, StatusCard } from '@/components/ui';
import { GroupSheet, NEW_PAYMENT, PaymentPicker, paymentReady, paymentsFromDraft, PriceSheet } from '@/components/shop/SaleParts';
import { reasonLabel } from '@/data/labels';
import { findItem, itemTitle } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import type { CartLine } from '@/data/types';
import { countText, GROUP_WORD, lineCount, lineCountText, lineKey, linePrice, lineTotal, needsCustomer, packName, saleTotal, shelfWarning } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatTime } from '@/lib/time';
import { colors } from '@/theme';

export default function CartScreen() {
  const { data, cart, setCartQty, setCartPrice, sellAsGroup, recordSale } = useShop();
  const { role, managesStock, personId, personName } = useSession();
  const [payDraft, setPayDraft] = useState(NEW_PAYMENT);
  const [editing, setEditing] = useState<CartLine | null>(null);
  const [grouping, setGrouping] = useState<CartLine | null>(null);
  const now = useNow();

  const total = saleTotal(cart);
  const payments = paymentsFromDraft(total, payDraft);
  const ready = paymentReady(total, payDraft);

  if (cart.length === 0) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Cart" back />
        <EmptyState icon="cart" title="Your cart is empty" message="Go back and tap + on what the customer is buying." />
      </SafeAreaView>
    );
  }

  const confirm = () => {
    const sale = recordSale(personId, payments, needsCustomer(payments) ? (payDraft.customerId ?? undefined) : undefined);
    router.replace({ pathname: '/record-sale/saved', params: { id: sale.id } });
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Cart" back action={{ label: 'Add more', onPress: () => router.back() }} />

        {cart.map((line) => {
          const item = findItem(data, line.itemId);
          if (!item) return null;
          const key = lineKey(line);
          const price = linePrice(line);
          const ownersPrice = line.pack?.listPrice ?? item.sellingPrice;
          const each = line.pack ? `a ${line.pack.word}` : 'each';
          const title = `${itemTitle(data, item)}${line.pack ? ` · ${packName(line.pack)}` : ''}`;
          const changed = price !== ownersPrice;
          const lowered = price < ownersPrice;
          // Cartons, groups and pieces of the same product come off the same shelf.
          const shelf = shelfWarning(cart.reduce((t, l) => t + (l.itemId === line.itemId ? l.qty : 0), 0), item.pieces);
          return (
            <Card key={key} className={lowered ? 'border-2 border-amber' : ''}>
              <View className="flex-row items-center gap-2">
                <View className="flex-1">
                  {/* A group's size is on the line below, so it isn't said twice. */}
                  <Text className="font-label text-label text-ink">{line.pack?.word === GROUP_WORD ? itemTitle(data, item) : title}</Text>
                  {line.pack ? <Text className="font-body text-small text-ink-muted">{lineCountText(line)} = {countText(line.qty, 'piece')}</Text> : null}
                </View>
                <QuantityStepper value={lineCount(line)} onChange={(q) => setCartQty(key, q)} label={`How many ${title}`} />
              </View>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Price ${formatKobo(price)} ${each}. Change price`}
                  onPress={() => setEditing(line)}
                  className="min-h-tap flex-row items-center gap-1.5 rounded-sm active:bg-paper-sunk">
                  <Text className="font-label text-label text-green-ink">{formatKobo(price)} {each}</Text>
                  {changed ? <Text className="font-body text-small text-ink-muted">(was {formatKobo(ownersPrice)})</Text> : null}
                  <Icon name="tag" size={16} color={colors.green.ink} />
                </Pressable>
                <NairaText amount={lineTotal(line)} size="label" />
              </View>
              {!line.pack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Sell a few ${title} for one price`}
                  onPress={() => setGrouping(line)}
                  className="min-h-tap flex-row items-center gap-1.5 self-start rounded-sm active:bg-paper-sunk">
                  <Icon name="plus" size={16} color={colors.green.ink} />
                  <Text className="font-label text-label text-green-ink">A few for one price</Text>
                </Pressable>
              ) : null}
              {changed && line.priceChangeReason ? (
                <Text className="self-start rounded-full bg-amber-tint px-2 py-0.5 font-label text-caption text-amber-ink">
                  {reasonLabel(line.priceChangeReason)}
                </Text>
              ) : null}
              {shelf.warn ? (
                <StatusCard
                  tone="amber"
                  title={managesStock ? `Only ${shelf.piecesLeft} left in stock` : 'Running low'}
                  message="Check the shelf before you confirm."
                />
              ) : null}
            </Card>
          );
        })}

        <PaymentPicker total={total} draft={payDraft} onChange={setPayDraft} />

        <View className="flex-row items-center gap-2">
          <Icon name="staff" size={16} color={colors.ink.muted} />
          <Text className="font-body text-small text-ink-muted">
            Recording as {personName} · Today {formatTime(now)}
          </Text>
        </View>
      </ScrollView>

      <View className="gap-2 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <View className="flex-row items-center justify-between">
          <Text className="font-label text-label text-ink-muted">Total</Text>
          <NairaText amount={total} size="title" />
        </View>
        <Button label={`Confirm sale — ${formatKobo(total)}`} icon="check-circle" disabled={!ready} onPress={confirm} />
      </View>

      {grouping ? (
        <GroupSheet
          title={itemTitle(data, findItem(data, grouping.itemId)!)}
          item={findItem(data, grouping.itemId)!}
          pieceCost={findItem(data, grouping.itemId)!.avgCost}
          qty={grouping.qty}
          byOwner={role === 'owner'}
          onClose={() => setGrouping(null)}
          onSave={(size, price, reason) => {
            sellAsGroup(grouping.itemId, size, price, reason);
            setGrouping(null);
          }}
        />
      ) : null}

      {editing ? (
        <PriceSheet
          listPrice={editing.pack?.listPrice ?? findItem(data, editing.itemId)!.sellingPrice}
          cost={findItem(data, editing.itemId)!.avgCost * (editing.pack?.size ?? 1)}
          packWord={editing.pack ? packName(editing.pack) : undefined}
          title={itemTitle(data, findItem(data, editing.itemId)!)}
          price={linePrice(editing)}
          reason={editing.priceChangeReason}
          qty={lineCount(editing)}
          byOwner={role === 'owner'}
          onClose={() => setEditing(null)}
          onSave={(price, reason) => {
            setCartPrice(lineKey(editing), price, reason);
            setEditing(null);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
