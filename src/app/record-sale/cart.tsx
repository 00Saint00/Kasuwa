/**
 * Screen 16 — Cart and confirm. Quantities, price changes with a reason (51–53), how they paid
 * including split (39, 50), and the Confirm button that only works when the money adds up.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BottomSheet,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Icon,
  NairaInput,
  NairaText,
  QuantityStepper,
  ScreenHeader,
  StatusCard,
} from '@/components/ui';
import { PRICE_REASONS, reasonLabel } from '@/data/labels';
import { findItem, itemTitle } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import type { CartLine } from '@/data/types';
import {
  checkPayments,
  checkPriceChange,
  fillRemaining,
  payAllWith,
  saleTotal,
  sellingBelowCost,
  shelfWarning,
  type Kobo,
  type Payment,
  type PriceChangeReason,
} from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatTime } from '@/lib/time';
import { colors } from '@/theme';

const PAY_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'pos', label: 'POS' },
  { value: 'split', label: 'Split' },
] as const;
type PayChoice = (typeof PAY_OPTIONS)[number]['value'];


export default function CartScreen() {
  const { data, cart, setCartQty, setCartPrice, recordSale } = useShop();
  const { role, personId, personName } = useSession();
  const [pay, setPay] = useState<PayChoice>('cash');
  const [splitCash, setSplitCash] = useState<Kobo | null>(null);
  const [splitPos, setSplitPos] = useState<Kobo | null>(null);
  const [editing, setEditing] = useState<CartLine | null>(null);
  const now = useNow();

  const total = saleTotal(cart);
  const payments: Payment[] =
    pay === 'split'
      ? fillRemaining(
          total,
          [
            { method: 'cash' as const, amount: splitCash ?? 0 },
            { method: 'pos' as const, amount: splitPos ?? 0 },
          ].filter((p) => p.amount > 0),
          'transfer',
        )
      : payAllWith(total, pay);
  const check = checkPayments(total, payments);
  const autoTransfer = payments.find((p) => p.method === 'transfer')?.amount ?? 0;

  if (cart.length === 0) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Cart" back />
        <EmptyState icon="cart" title="Your cart is empty" message="Go back and tap + on what the customer is buying." />
      </SafeAreaView>
    );
  }

  const confirm = () => {
    const sale = recordSale(personId, payments);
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
                  title={`Only ${shelf.piecesLeft} left in stock`}
                  message="Check the shelf before you confirm."
                />
              ) : null}
            </Card>
          );
        })}

        <Text className="font-label text-label text-ink">How did they pay?</Text>
        <ChipGroup label="How did they pay?" options={PAY_OPTIONS} value={pay} onChange={setPay} />

        {pay === 'split' ? (
          <Card>
            <NairaInput label="Cash" value={splitCash} onChange={setSplitCash} placeholder="0" />
            <NairaInput label="POS (optional)" value={splitPos} onChange={setSplitPos} placeholder="0" />
            <View className="flex-row items-center justify-between">
              <Text className="font-label text-label text-ink">Transfer (the rest)</Text>
              <NairaText amount={autoTransfer} size="label" tone="muted" />
            </View>
            {check.ok ? (
              <StatusCard tone="green" title={`${formatKobo(check.covered)} of ${formatKobo(total)} covered`} />
            ) : check.problem === 'over' ? (
              <StatusCard tone="red" title={`${formatKobo(check.over)} more than the total`} message="Amounts must add up to the sale total." />
            ) : (
              <StatusCard tone="amber" title={`${formatKobo(check.remaining)} still to cover`} message={`Amounts must add up to ${formatKobo(total)}.`} />
            )}
          </Card>
        ) : null}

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
        <Button label={`Confirm sale — ${formatKobo(total)}`} icon="check-circle" disabled={!check.ok} onPress={confirm} />
      </View>

      {editing ? (
        <PriceSheet
          line={editing}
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

/** Screens 52–53: change price. A salesperson lowering a price must give a reason, and the owner sees it. */
function PriceSheet({
  line,
  byOwner,
  onClose,
  onSave,
}: {
  line: CartLine;
  byOwner: boolean;
  onClose: () => void;
  onSave: (price: Kobo, reason?: PriceChangeReason) => void;
}) {
  const { data } = useShop();
  const item = findItem(data, line.itemId)!;
  const [price, setPrice] = useState<Kobo | null>(line.unitPrice);
  const [reason, setReason] = useState<PriceChangeReason | null>(line.priceChangeReason ?? null);

  const check = checkPriceChange({
    listPrice: item.sellingPrice,
    newPrice: price ?? 0,
    reason,
    byOwner,
    staffMayChangePrices: true,
  });

  return (
    <BottomSheet visible onClose={onClose} title="Change price" aside={`Owner's price ${formatKobo(item.sellingPrice)}`}>
      <NairaInput label={itemTitle(data, item)} size="lg" value={price} onChange={setPrice} autoFocus />
      {check.flagForOwner && price ? (
        <StatusCard
          tone="amber"
          title={`${formatKobo((item.sellingPrice - price) * line.qty)} less than the owner's price`}
          message="The owner will see this price change and your reason."
        />
      ) : null}
      {byOwner && price && sellingBelowCost(price, item.avgCost).below ? (
        <StatusCard
          tone="red"
          title={`Less than you paid (${formatKobo(item.avgCost)})`}
          message={`You lose ${formatKobo(sellingBelowCost(price, item.avgCost).lossPerPiece)} on each one.`}
        />
      ) : null}
      <View className="flex-row items-baseline justify-between">
        <Text className="font-label text-label text-ink">Reason {check.reasonRequired ? '(required)' : '(optional)'}</Text>
        {check.reasonRequired && !reason ? <Text className="font-label text-small text-amber-ink">Choose one</Text> : null}
      </View>
      <ChipGroup label="Reason" options={PRICE_REASONS} value={reason} onChange={setReason} />
      <Button
        label="Save price"
        disabled={!check.canSave}
        onPress={() => onSave(price ?? item.sellingPrice, check.kind === 'unchanged' ? undefined : (reason ?? undefined))}
      />
    </BottomSheet>
  );
}
