/**
 * Parts shared by the cart (recording a sale) and Fix sale: the change-price sheet and "How did they pay?".
 */
import { useState } from 'react';
import { Text, View } from 'react-native';

import { BottomSheet, Button, Card, ChipGroup, NairaInput, NairaText, QuantityStepper, StatusCard } from '@/components/ui';
import { PRICE_REASONS } from '@/data/labels';
import { customerName } from '@/data/selectors';
import { useShop } from '@/data/store';
import {
  checkPayments,
  checkPriceChange,
  fillRemaining,
  lastGroupPrice,
  needsCustomer,
  ownersPriceFor,
  payAllWith,
  payLaterAmount,
  sellingBelowCost,
  type Kobo,
  type MoneyInMethod,
  type Payment,
  type PriceChangeReason,
} from '@/domain';
import { formatKobo } from '@/lib/naira';
import { formatDate } from '@/lib/time';

import { CustomerPicker } from './CustomerPicker';

/* ---------- How did they pay? ---------- */

export const PAY_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'pos', label: 'POS' },
  { value: 'split', label: 'Split' },
  { value: 'later', label: 'Pay later' },
] as const;
export type PayChoice = (typeof PAY_OPTIONS)[number]['value'];

const NOW_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'pos', label: 'POS' },
] as const satisfies readonly { value: MoneyInMethod; label: string }[];

/** What the payment chips and fields hold while the screen is open. */
export type PaymentDraft = {
  pay: PayChoice;
  splitCash: Kobo | null;
  splitPos: Kobo | null;
  /** Pay later: who owes. */
  customerId: string | null;
  /** Pay later: part paid now (optional), and how. */
  paidNow: Kobo | null;
  paidNowMethod: MoneyInMethod;
};

export const NEW_PAYMENT: PaymentDraft = { pay: 'cash', splitCash: null, splitPos: null, customerId: null, paidNow: null, paidNowMethod: 'cash' };

/** Split: cash and POS are typed, transfer takes whatever is left. Pay later: anything paid now, the rest owed. */
export function paymentsFromDraft(total: Kobo, draft: PaymentDraft): Payment[] {
  if (draft.pay === 'later') {
    const now = draft.paidNow ?? 0;
    if (now <= 0) return payAllWith(total, 'later');
    return [
      { method: draft.paidNowMethod, amount: now },
      { method: 'later', amount: total - now },
    ];
  }
  if (draft.pay !== 'split') return payAllWith(total, draft.pay);
  return fillRemaining(
    total,
    [
      { method: 'cash' as const, amount: draft.splitCash ?? 0 },
      { method: 'pos' as const, amount: draft.splitPos ?? 0 },
    ].filter((p) => p.amount > 0),
    'transfer',
  );
}

/** Confirm is allowed when the money adds up and, for Pay later, the customer is chosen. */
export function paymentReady(total: Kobo, draft: PaymentDraft): boolean {
  const payments = paymentsFromDraft(total, draft);
  return checkPayments(total, payments).ok && (!needsCustomer(payments) || Boolean(draft.customerId));
}

/** Opening Fix sale: show how the sale was paid. */
export function draftFromPayments(payments: readonly Payment[], customerId?: string): PaymentDraft {
  const base = { ...NEW_PAYMENT, customerId: customerId ?? null };
  const later = payments.find((p) => p.method === 'later');
  if (later) {
    const now = payments.find((p) => p.method !== 'later');
    return { ...base, pay: 'later', paidNow: now?.amount ?? null, paidNowMethod: now && now.method !== 'later' ? now.method : 'cash' };
  }
  if (payments.length === 1) return { ...base, pay: payments[0].method as PayChoice };
  return {
    ...base,
    pay: 'split',
    splitCash: payments.find((p) => p.method === 'cash')?.amount ?? null,
    splitPos: payments.find((p) => p.method === 'pos')?.amount ?? null,
  };
}

export function PaymentPicker({
  total,
  draft,
  onChange,
}: {
  total: Kobo;
  draft: PaymentDraft;
  onChange: (next: PaymentDraft) => void;
}) {
  const { data } = useShop();
  const payments = paymentsFromDraft(total, draft);
  const check = checkPayments(total, payments);
  const autoTransfer = payments.find((p) => p.method === 'transfer')?.amount ?? 0;
  const owes = payLaterAmount(payments);

  return (
    <>
      <Text className="font-label text-label text-ink">How did they pay?</Text>
      <ChipGroup label="How did they pay?" options={PAY_OPTIONS} value={draft.pay} onChange={(pay) => onChange({ ...draft, pay })} />
      {draft.pay === 'later' ? (
        <Card>
          <CustomerPicker value={draft.customerId} onChange={(customerId) => onChange({ ...draft, customerId })} />
          <NairaInput
            label="Paid some now? (optional)"
            helper="Leave empty if they pay nothing today"
            value={draft.paidNow}
            onChange={(paidNow) => onChange({ ...draft, paidNow })}
            placeholder="0"
          />
          {draft.paidNow ? (
            <ChipGroup
              label="How they paid the part now"
              options={NOW_OPTIONS}
              value={draft.paidNowMethod}
              onChange={(paidNowMethod) => onChange({ ...draft, paidNowMethod })}
            />
          ) : null}
          {check.problem === 'empty-payment' || check.problem === 'over' ? (
            <StatusCard
              tone="red"
              title="That's the whole sale or more"
              message={`If they pay all ${formatKobo(total)} now, choose Cash, Transfer or POS instead.`}
            />
          ) : (
            <StatusCard
              tone="amber"
              icon="info"
              title={`${draft.customerId ? customerName(data, draft.customerId) : 'The customer'} will owe ${formatKobo(owes)}`}
              message={
                draft.customerId
                  ? 'The owner sees it in "Who owes you". It is not expected in your end of day.'
                  : 'Choose who is buying to confirm the sale.'
              }
            />
          )}
        </Card>
      ) : null}
      {draft.pay === 'split' ? (
        <Card>
          <NairaInput label="Cash" value={draft.splitCash} onChange={(splitCash) => onChange({ ...draft, splitCash })} placeholder="0" />
          <NairaInput
            label="POS (optional)"
            value={draft.splitPos}
            onChange={(splitPos) => onChange({ ...draft, splitPos })}
            placeholder="0"
          />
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
    </>
  );
}

/* ---------- A few for one price, typed while selling ---------- */

/** "3 for ₦100" when the owner hasn't set it. The same rules as changing a price: a lower one needs a reason. */
export function GroupSheet({
  title,
  item,
  pieceCost,
  qty,
  byOwner,
  onClose,
  onSave,
}: {
  title: string;
  /** The owner's prices, and what one cost. */
  item: { id: string; sellingPrice: Kobo; groupSize?: number; groupPrice?: Kobo };
  pieceCost: Kobo;
  /** How many singles are in the cart now. */
  qty: number;
  byOwner: boolean;
  onClose: () => void;
  onSave: (size: number, price: Kobo, reason?: PriceChangeReason) => void;
}) {
  const { data } = useShop();
  const [size, setSize] = useState(Math.max(qty, 2));
  // Undefined until they type: then what they typed stays, whatever the count.
  const [typed, setPrice] = useState<Kobo | null | undefined>(undefined);
  // The owner's own offer first, then what this shop last sold that many for.
  const offer = item.groupSize === size ? item.groupPrice : undefined;
  const last = offer ? null : lastGroupPrice(data.sales, item.id, size);
  const price = typed === undefined ? (offer ?? last?.price ?? null) : typed;
  const [reason, setReason] = useState<PriceChangeReason | null>('bought-many');
  const mayChange = byOwner || data.shop.staffCanChangePrices;
  const owners = ownersPriceFor(item, size);
  const check = checkPriceChange({ listPrice: owners, newPrice: price ?? 0, reason, byOwner, staffMayChangePrices: data.shop.staffCanChangePrices });
  const cost = pieceCost * size;

  if (!mayChange) {
    return (
      <BottomSheet visible onClose={onClose} title="A few for one price">
        <StatusCard tone="grey" icon="lock" title="Only the owner can change prices" message="Ask the owner to add this price to the product." />
        <Button label="Got it" onPress={onClose} />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet visible onClose={onClose} title="A few for one price">
      <Text className="font-body-semibold text-body text-ink-muted">{title}</Text>
      <View className="flex-row items-center justify-between gap-2">
        <Text className="font-label text-label text-ink">How many together?</Text>
        <QuantityStepper value={size} onChange={setSize} min={2} label="How many together" />
      </View>
      <NairaInput
        label={`Price for all ${size}`}
        helper={
          typed === undefined && last
            ? `Last sold for this on ${formatDate(last.at)}. You can change it. At the owner's prices: ${formatKobo(owners)}`
            : `At the owner's prices: ${formatKobo(owners)}`
        }
        size="lg"
        value={price}
        onChange={setPrice}
        placeholder="0"
      />
      {check.flagForOwner && price ? (
        <StatusCard tone="amber" title={`${formatKobo(owners - price)} less than the owner's price`} message="The owner will see this price change and your reason." />
      ) : null}
      {byOwner && price && cost && price < cost ? (
        <StatusCard tone="red" title={`${size} together cost you ${formatKobo(cost)}`} message={`You lose ${formatKobo(cost - price)} each time.`} />
      ) : null}
      {check.flagForOwner ? <ChipGroup label="Reason" options={PRICE_REASONS} value={reason} onChange={setReason} /> : null}
      <Button
        label={price ? `Sell ${size} for ${formatKobo(price)}` : 'Type the price'}
        disabled={!price || !check.canSave}
        onPress={() => price && onSave(size, price, check.kind === 'lowered' ? (reason ?? undefined) : undefined)}
      />
    </BottomSheet>
  );
}

/* ---------- Change price (screens 52–53) ---------- */

/** A salesperson lowering a price must give a reason, and the owner sees it. */
export function PriceSheet({
  listPrice,
  cost,
  packWord,
  title,
  price: startPrice,
  reason: startReason,
  qty,
  byOwner,
  onClose,
  onSave,
}: {
  /** The owner's price, and what it cost the shop: for one piece, or one carton when `packWord` is set. */
  listPrice: Kobo;
  cost: Kobo;
  packWord?: string;
  title: string;
  price: Kobo;
  reason?: PriceChangeReason;
  qty: number;
  byOwner: boolean;
  onClose: () => void;
  onSave: (price: Kobo, reason?: PriceChangeReason) => void;
}) {
  const { data } = useShop();
  const [price, setPrice] = useState<Kobo | null>(startPrice);
  const [reason, setReason] = useState<PriceChangeReason | null>(startReason ?? null);
  const locked = !byOwner && !data.shop.staffCanChangePrices;

  const check = checkPriceChange({
    listPrice,
    newPrice: price ?? 0,
    reason,
    byOwner,
    staffMayChangePrices: data.shop.staffCanChangePrices,
  });

  if (locked) {
    return (
      <BottomSheet visible onClose={onClose} title="Change price" aside={`Owner's price ${formatKobo(listPrice)}${packWord ? ` a ${packWord}` : ''}`}>
        <StatusCard
          tone="grey"
          icon="lock"
          title="Only the owner can change prices"
          message={`Sell at ${formatKobo(listPrice)}. If a customer wants a better price, ask the owner.`}
        />
        <Button label="Got it" onPress={onClose} />
      </BottomSheet>
    );
  }
  const loss = price ? sellingBelowCost(price, cost) : null;

  return (
    <BottomSheet visible onClose={onClose} title="Change price" aside={`Owner's price ${formatKobo(listPrice)}${packWord ? ` a ${packWord}` : ''}`}>
      <NairaInput label={title} size="lg" value={price} onChange={setPrice} autoFocus />
      {check.flagForOwner && price ? (
        <StatusCard
          tone="amber"
          title={`${formatKobo((listPrice - price) * qty)} less than the owner's price`}
          message="The owner will see this price change and your reason."
        />
      ) : null}
      {byOwner && loss?.below ? (
        <StatusCard
          tone="red"
          title={`Less than you paid (${formatKobo(cost)})`}
          message={`You lose ${formatKobo(loss.lossPerPiece)} on each ${packWord ?? 'one'}.`}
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
        onPress={() => onSave(price ?? listPrice, check.kind === 'unchanged' ? undefined : (reason ?? undefined))}
      />
    </BottomSheet>
  );
}
