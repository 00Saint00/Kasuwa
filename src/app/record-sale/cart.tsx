/**
 * Screen 16 — Cart and confirm. Quantities, price changes with a reason (51–53), how they paid
 * including split (39, 50), and the Confirm button that only works when the money adds up.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, Icon, NairaText, QuantityStepper, ScreenHeader, StatusCard } from '@/components/ui';
import { NEW_PAYMENT, PaymentPicker, paymentReady, paymentsFromDraft, PriceSheet } from '@/components/shop/SaleParts';
import { reasonLabel } from '@/data/labels';
import { findItem, itemTitle } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import type { CartLine } from '@/data/types';
import { needsCustomer, saleTotal, shelfWarning } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatTime } from '@/lib/time';
import { colors } from '@/theme';

export default function CartScreen() {
  const { data, cart, setCartQty, setCartPrice, recordSale } = useShop();
  const { role, personId, personName } = useSession();
  const [payDraft, setPayDraft] = useState(NEW_PAYMENT);
  const [editing, setEditing] = useState<CartLine | null>(null);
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
          const changed = line.unitPrice !== item.sellingPrice;
          const lowered = line.unitPrice < item.sellingPrice;
          const shelf = shelfWarning(line.qty, item.pieces);
          return (
            <Card key={line.itemId} className={lowered ? 'border-2 border-amber' : ''}>
              <View className="flex-row items-center gap-2">
                <Text className="flex-1 font-label text-label text-ink">{itemTitle(data, item)}</Text>
                <QuantityStepper value={line.qty} onChange={(q) => setCartQty(line.itemId, q)} label={`How many ${itemTitle(data, item)}`} />
              </View>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Price ${formatKobo(line.unitPrice)} each. Change price`}
                  onPress={() => setEditing(line)}
                  className="min-h-tap flex-row items-center gap-1.5 rounded-sm active:bg-paper-sunk">
                  <Text className="font-label text-label text-green-ink">{formatKobo(line.unitPrice)} each</Text>
                  {changed ? <Text className="font-body text-small text-ink-muted">(was {formatKobo(item.sellingPrice)})</Text> : null}
                  <Icon name="tag" size={16} color={colors.green.ink} />
                </Pressable>
                <NairaText amount={line.qty * line.unitPrice} size="label" />
              </View>
              {changed && line.priceChangeReason ? (
                <Text className="self-start rounded-full bg-amber-tint px-2 py-0.5 font-label text-caption text-amber-ink">
                  {reasonLabel(line.priceChangeReason)}
                </Text>
              ) : null}
              {shelf.warn ? (
                <StatusCard
                  tone="amber"
                  title={role === 'owner' ? `Only ${shelf.piecesLeft} left in stock` : 'Running low'}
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

      {editing ? (
        <PriceSheet
          item={findItem(data, editing.itemId)!}
          title={itemTitle(data, findItem(data, editing.itemId)!)}
          price={editing.unitPrice}
          reason={editing.priceChangeReason}
          qty={editing.qty}
          byOwner={role === 'owner'}
          onClose={() => setEditing(null)}
          onSave={(price, reason) => {
            setCartPrice(editing.itemId, price, reason);
            setEditing(null);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
