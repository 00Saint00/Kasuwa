/**
 * Fix a sale: change a quantity, take an item off, change a price or how they paid. Stock moves by the
 * difference. A reason is required and the owner sees what it was before. New items are a new sale;
 * cancelling the whole sale is done from the sale itself.
 * After their end of day, a salesperson's fix is sent to the owner and counts only when approved.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { draftFromPayments, PaymentPicker, paymentReady, paymentsFromDraft, PriceSheet } from '@/components/shop/SaleParts';
import { Button, Card, ChipGroup, EmptyState, Icon, NairaText, QuantityStepper, ScreenHeader, StatusCard, useToast } from '@/components/ui';
import { EDIT_REASONS, reasonLabel } from '@/data/labels';
import { findItem, isHandedOver, itemTitle, saleChangeText } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import type { SaleLineRecord } from '@/data/types';
import { canEditSale, checkSaleEdit, countText, lineCount, lineCountText, lineKey, lineListPrice, linePrice, linePriceChanged, lineTotal, packName, saleTotal, withCount, withPrice, type SaleEditReason } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatTime } from '@/lib/time';
import { colors } from '@/theme';

const WHY_NOT = {
  voided: 'This sale was cancelled.',
  'not-yours': 'You can only fix your own sales.',
  'too-old': 'This sale is more than a week old. Ask the owner.',
} as const;

export default function FixSaleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, editSale, requestSaleChange } = useShop();
  const { role, personId } = useSession();
  const now = useNow();
  const toast = useToast();
  const sale = data.sales.find((s) => s.id === id);

  const [lines, setLines] = useState<SaleLineRecord[]>(() => sale?.lines ?? []);
  const [payDraft, setPayDraft] = useState(() => draftFromPayments(sale?.payments ?? [], sale?.customerId));
  const [reason, setReason] = useState<SaleEditReason | null>(null);
  const [pricing, setPricing] = useState<SaleLineRecord | null>(null);

  if (!sale) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Fix sale" back />
        <EmptyState icon="sales" title="Sale not found" />
      </SafeAreaView>
    );
  }

  const byOwner = role === 'owner';
  const allowed = canEditSale({ sale, personId, byOwner, now, handoverSent: isHandedOver(data, sale) });
  if (!allowed.ok) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Fix sale" back />
        <StatusCard tone="grey" icon="lock" title="This sale can't be changed" message={WHY_NOT[allowed.why]} />
      </SafeAreaView>
    );
  }

  const total = saleTotal(lines);
  const payments = paymentsFromDraft(total, payDraft);
  const check = checkSaleEdit(sale, { lines, payments }, reason);
  const canSave = check.ok && paymentReady(total, payDraft);
  const setQty = (key: string, count: number) =>
    setLines((ls) => (count <= 0 ? ls.filter((l) => lineKey(l) !== key) : ls.map((l) => (lineKey(l) === key ? withCount(l, count) : l))));

  const ask = allowed.needsOwner;
  const save = () => {
    if (!canSave || !reason) return;
    const customerId = payDraft.customerId ?? undefined;
    if (ask) {
      requestSaleChange(sale.id, { byId: personId, reason, lines, payments, customerId });
      toast.show('Sent. The owner will approve it or keep the sale as it was.');
    } else {
      editSale(sale.id, lines, payments, personId, reason, customerId);
      toast.show(byOwner ? 'Sale fixed' : 'Sale fixed. The owner will see the change.');
    }
    router.back();
  };

  const hint =
    check.problem === 'nothing-changed'
      ? 'Change something to save.'
      : check.problem === 'payments'
        ? `Payments must add up to ${formatKobo(total)}.`
        : check.ok && !canSave
          ? 'Choose who owes the Pay later part.'
        : check.problem === 'choose-a-reason'
          ? 'Choose a reason to save.'
          : null;

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title={ask ? 'Ask to change sale' : 'Fix sale'} back aside={formatTime(sale.at)} />
        {ask ? (
          <StatusCard
            tone="amber"
            icon="info"
            title="The owner approves this change"
            message="You sent your end of day, so the sale stays as it is until the owner says yes."
          />
        ) : !byOwner ? (
          <StatusCard tone="amber" icon="info" title="The owner will see this fix" message="They see what the sale was before and your reason." />
        ) : null}

        {sale.lines.map((original) => {
          const item = findItem(data, original.itemId);
          const line = lines.find((l) => lineKey(l) === lineKey(original));
          if (!item) return null;
          const word = original.pack?.word;
          const title = `${itemTitle(data, item)}${original.pack ? ` · ${packName(original.pack)}` : ''}`;
          const each = word ? `a ${word}` : 'each';
          if (!line) {
            return (
              <Card key={lineKey(original)} className="bg-paper-sunk">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="flex-1 font-label text-label text-ink-muted line-through">{title}</Text>
                  <Button label="Put back" variant="link" onPress={() => setLines((ls) => [...ls, original])} />
                </View>
                <Text className="font-body text-small text-ink-muted">Taken off this sale. {lineCountText(original)} back on the shelf.</Text>
              </Card>
            );
          }
          const lastLine = lines.length === 1;
          return (
            <Card key={lineKey(line)}>
              <View className="flex-row items-center gap-2">
                <Text className="flex-1 font-label text-label text-ink">{title}</Text>
                <QuantityStepper
                  value={lineCount(line)}
                  onChange={(q) => setQty(lineKey(line), q)}
                  min={lastLine ? 1 : 0}
                  label={`How many ${title}`}
                />
              </View>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Price ${formatKobo(linePrice(line))} ${each}. Change price`}
                  onPress={() => setPricing(line)}
                  className="min-h-tap flex-row items-center gap-1.5 rounded-sm active:bg-paper-sunk">
                  <Text className="font-label text-label text-green-ink">{formatKobo(linePrice(line))} {each}</Text>
                  {linePriceChanged(line) ? (
                    <Text className="font-body text-small text-ink-muted">(was {formatKobo(lineListPrice(line))})</Text>
                  ) : null}
                  <Icon name="tag" size={16} color={colors.green.ink} />
                </Pressable>
                <NairaText amount={lineTotal(line)} size="label" />
              </View>
              {linePriceChanged(line) && line.priceChangeReason ? (
                <Text className="self-start rounded-full bg-amber-tint px-2 py-0.5 font-label text-caption text-amber-ink">
                  {reasonLabel(line.priceChangeReason)}
                </Text>
              ) : null}
              {line.qty !== original.qty ? (
                <Text className="font-body text-small text-ink-muted">
                  Was {lineCountText(original)}.{' '}
                  {line.qty < original.qty ? `${countText(lineCount(original) - lineCount(line), word)} back on the shelf.` : `${countText(lineCount(line) - lineCount(original), word)} more taken off the shelf.`}
                </Text>
              ) : null}
            </Card>
          );
        })}
        <Text className="font-body text-small text-ink-muted">
          Customer bought something else too? Record it as a new sale. To cancel the whole sale, go back and tap Cancel sale.
        </Text>

        <PaymentPicker total={total} draft={payDraft} onChange={setPayDraft} />

        <Text className="font-label text-label text-ink">Why are you fixing it? (required)</Text>
        <ChipGroup label="Why are you fixing it?" options={EDIT_REASONS} value={reason} onChange={setReason} />

        {check.changes.length ? (
          <Card title="What will change">
            {check.changes.map((c, i) => (
              <Text key={i} className="font-body text-body text-ink">
                {saleChangeText(data, c)}
              </Text>
            ))}
          </Card>
        ) : null}
      </ScrollView>

      <View className="gap-2 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <View className="flex-row items-center justify-between">
          <Text className="font-label text-label text-ink-muted">New total</Text>
          <NairaText amount={total} size="title" />
        </View>
        {hint ? <Text className="text-center font-body text-small text-ink-muted">{hint}</Text> : null}
        <Button label={ask ? 'Send to owner' : 'Save fix'} icon="check-circle" disabled={!canSave} onPress={save} />
      </View>

      {pricing ? (
        <PriceSheet
          listPrice={lineListPrice(pricing)}
          cost={findItem(data, pricing.itemId)!.avgCost * (pricing.pack?.size ?? 1)}
          packWord={pricing.pack ? packName(pricing.pack) : undefined}
          title={itemTitle(data, findItem(data, pricing.itemId)!)}
          price={linePrice(pricing)}
          reason={pricing.priceChangeReason}
          qty={lineCount(pricing)}
          byOwner={byOwner}
          onClose={() => setPricing(null)}
          onSave={(price, why) => {
            setLines((ls) =>
              ls.map((l) =>
                lineKey(l) === lineKey(pricing) ? { ...withPrice(l, price), priceChangeReason: price !== lineListPrice(l) ? why : undefined } : l,
              ),
            );
            setPricing(null);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
