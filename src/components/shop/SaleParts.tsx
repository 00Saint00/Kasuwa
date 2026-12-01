/**
 * Parts shared by the cart (recording a sale) and Fix sale: the change-price sheet and "How did they pay?".
 */
import { useState } from 'react';
import { Text, View } from 'react-native';

import { BottomSheet, Button, Card, ChipGroup, NairaInput, NairaText, StatusCard } from '@/components/ui';
import { PRICE_REASONS } from '@/data/labels';
import type { Item } from '@/data/types';
import {
  checkPayments,
  checkPriceChange,
  fillRemaining,
  payAllWith,
  sellingBelowCost,
  type Kobo,
  type Payment,
  type PriceChangeReason,
} from '@/domain';
import { formatKobo } from '@/lib/naira';

/* ---------- How did they pay? ---------- */

export const PAY_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'pos', label: 'POS' },
  { value: 'split', label: 'Split' },
] as const;
export type PayChoice = (typeof PAY_OPTIONS)[number]['value'];

/** What the payment chips and split fields hold while the screen is open. */
export type PaymentDraft = { pay: PayChoice; splitCash: Kobo | null; splitPos: Kobo | null };

export const NEW_PAYMENT: PaymentDraft = { pay: 'cash', splitCash: null, splitPos: null };

/** Split: cash and POS are typed, transfer takes whatever is left. */
export function paymentsFromDraft(total: Kobo, draft: PaymentDraft): Payment[] {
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

/** Opening Fix sale: show how the sale was paid. */
export function draftFromPayments(payments: readonly Payment[]): PaymentDraft {
  if (payments.length === 1) return { pay: payments[0].method, splitCash: null, splitPos: null };
  return {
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
  const payments = paymentsFromDraft(total, draft);
  const check = checkPayments(total, payments);
  const autoTransfer = payments.find((p) => p.method === 'transfer')?.amount ?? 0;

  return (
    <>
      <Text className="font-label text-label text-ink">How did they pay?</Text>
      <ChipGroup label="How did they pay?" options={PAY_OPTIONS} value={draft.pay} onChange={(pay) => onChange({ ...draft, pay })} />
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

/* ---------- Change price (screens 52–53) ---------- */

/** A salesperson lowering a price must give a reason, and the owner sees it. */
export function PriceSheet({
  item,
  title,
  price: startPrice,
  reason: startReason,
  qty,
  byOwner,
  onClose,
  onSave,
}: {
  item: Item;
  title: string;
  price: Kobo;
  reason?: PriceChangeReason;
  qty: number;
  byOwner: boolean;
  onClose: () => void;
  onSave: (price: Kobo, reason?: PriceChangeReason) => void;
}) {
  const [price, setPrice] = useState<Kobo | null>(startPrice);
  const [reason, setReason] = useState<PriceChangeReason | null>(startReason ?? null);

  const check = checkPriceChange({
    listPrice: item.sellingPrice,
    newPrice: price ?? 0,
    reason,
    byOwner,
    staffMayChangePrices: true,
  });
  const loss = price ? sellingBelowCost(price, item.avgCost) : null;

  return (
    <BottomSheet visible onClose={onClose} title="Change price" aside={`Owner's price ${formatKobo(item.sellingPrice)}`}>
      <NairaInput label={title} size="lg" value={price} onChange={setPrice} autoFocus />
      {check.flagForOwner && price ? (
        <StatusCard
          tone="amber"
          title={`${formatKobo((item.sellingPrice - price) * qty)} less than the owner's price`}
          message="The owner will see this price change and your reason."
        />
      ) : null}
      {byOwner && loss?.below ? (
        <StatusCard
          tone="red"
          title={`Less than you paid (${formatKobo(item.avgCost)})`}
          message={`You lose ${formatKobo(loss.lossPerPiece)} on each one.`}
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
