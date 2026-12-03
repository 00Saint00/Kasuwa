/**
 * One Pay later customer: what they owe, since when, and their report — every sale and payment with what was
 * owed after it. "Payment received" takes a part or the whole amount; once it adds up they are "Paid in full".
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomSheet, Button, Card, ChipGroup, EmptyState, Icon, NairaInput, NairaText, ScreenHeader, StatusCard, useToast } from '@/components/ui';
import { balanceOf, findCustomer, methodLabel, personName, saleItemsText } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { checkDebtPayment, daysOwing, type Kobo, type MoneyInMethod } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatDate } from '@/lib/time';
import { colors } from '@/theme';

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'pos', label: 'POS' },
] as const satisfies readonly { value: MoneyInMethod; label: string }[];

/** "0803 555 0147" → "2348035550147" for a WhatsApp link. */
const whatsappNumber = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('0') ? `234${digits.slice(1)}` : digits;
};

export default function CustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, receivePayment } = useShop();
  const { role, personId } = useSession();
  const now = useNow();
  const toast = useToast();
  const [paying, setPaying] = useState(false);
  const [amount, setAmount] = useState<Kobo | null>(null);
  const [method, setMethod] = useState<MoneyInMethod>('cash');
  const customer = findCustomer(data, id);

  if (!customer) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Customer" back />
        <EmptyState icon="staff" title="Customer not found" />
      </SafeAreaView>
    );
  }

  const b = balanceOf(data, customer);
  const byOwner = role === 'owner';
  const check = checkDebtPayment(b.owed, amount);
  const days = b.owedSince ? daysOwing(b.owedSince, now) : 0;

  const openPay = () => {
    setAmount(b.owed);
    setMethod('cash');
    setPaying(true);
  };

  const save = () => {
    if (!check.ok || amount === null) return;
    receivePayment({ customerId: customer.id, amount, method, byId: personId });
    setPaying(false);
    toast.show(check.left === 0 ? `${customer.name} has paid in full` : `${formatKobo(amount)} received. ${formatKobo(check.left)} left.`);
  };

  const remind = () => {
    if (!customer.phone || !b.owedSince) return;
    const text = `Hello ${customer.name}, this is ${data.shop.name}. A reminder that ${formatKobo(b.owed)} is still owing from ${formatDate(b.owedSince)}. Thank you.`;
    Linking.openURL(`https://wa.me/${whatsappNumber(customer.phone)}?text=${encodeURIComponent(text)}`).catch(() =>
      toast.show("Couldn't open WhatsApp on this phone"),
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title={customer.name} subtitle={customer.phone ?? 'No phone number'} back />

        {b.owed > 0 ? (
          <View className="gap-1 rounded-card bg-amber-tint p-card" accessible accessibilityLabel={`Owes ${formatKobo(b.owed)} since ${formatDate(b.owedSince!)}`}>
            <Text className="font-body-semibold text-small text-amber-ink">Still owes</Text>
            <NairaText amount={b.owed} size="display" />
            <Text className="font-body-semibold text-small text-amber-ink">
              Since {formatDate(b.owedSince!)} · {days === 0 ? 'today' : days === 1 ? '1 day' : `${days} days`}
            </Text>
          </View>
        ) : b.paidInFullOn ? (
          <StatusCard tone="green" title={`Paid in full on ${formatDate(b.paidInFullOn)}`} message={`${formatKobo(b.totalPaid)} paid for ${formatKobo(b.totalCredit)} of Pay later.`} />
        ) : (
          <StatusCard tone="grey" title="Owes nothing" message="No Pay later sales for this customer." />
        )}

        {b.overpaid > 0 && byOwner ? (
          <StatusCard
            tone="amber"
            title={`Paid ${formatKobo(b.overpaid)} more than they owe`}
            message="A Pay later sale was voided after they paid. Give it back or keep it for their next buy."
          />
        ) : null}

        {b.owed > 0 ? <Button label="Payment received" icon="check-circle" onPress={openPay} /> : null}
        {b.owed > 0 && byOwner && customer.phone ? <Button label="Remind on WhatsApp" variant="secondary" onPress={remind} /> : null}

        <Card title="Report" aside="Oldest first">
          <View className="flex-row gap-2">
            <Text className="w-14 font-body-semibold text-caption text-ink-muted">Date</Text>
            <Text className="flex-1 text-right font-body-semibold text-caption text-ink-muted">Amount</Text>
            <Text className="w-24 text-right font-body-semibold text-caption text-ink-muted">Owing after</Text>
          </View>
          {b.ledger.length === 0 ? <Text className="font-body text-body text-ink-muted">Nothing yet.</Text> : null}
          {b.ledger.map((e) => {
            const sale = e.kind === 'sale' ? data.sales.find((s) => s.id === e.id) : undefined;
            const payment = e.kind === 'payment' ? data.debtPayments.find((p) => p.id === e.id) : undefined;
            const what =
              e.kind === 'sale'
                ? `Sale (${personName(data, sale?.staffId ?? '')}): ${sale ? saleItemsText(data, sale) : ''}`
                : `Paid, ${methodLabel(e.method).toLowerCase()} (to ${personName(data, payment?.byId ?? '')})`;
            // Two lines so the words get the full width on a small phone: what happened, then the numbers.
            const row = (
              <View className="min-h-tap gap-0.5 border-t border-paper-line py-2">
                <Text className={`font-body text-body ${e.kind === 'payment' ? 'text-green-ink' : 'text-ink'}`}>{what}</Text>
                <View className="flex-row items-center gap-2">
                  <Text className="w-14 font-body text-small text-ink-muted">{formatDate(e.at)}</Text>
                  <Text className="flex-1 text-right font-body-semibold text-small text-ink">
                    {e.kind === 'payment' ? '−' : '+'}
                    {formatKobo(e.amount)}
                  </Text>
                  <Text className="w-24 text-right font-label text-small text-ink">{e.balance === 0 ? 'Paid' : formatKobo(e.balance)}</Text>
                </View>
              </View>
            );
            return sale ? (
              <Pressable
                key={e.id}
                accessibilityRole="button"
                accessibilityLabel={`${formatDate(e.at)}, ${what}, ${formatKobo(e.amount)}. Open sale`}
                onPress={() => router.push({ pathname: '/sale/[id]', params: { id: sale.id } })}
                className="rounded-sm active:bg-paper-sunk">
                {row}
              </Pressable>
            ) : (
              <View key={e.id}>{row}</View>
            );
          })}
          {b.paidInFullOn ? (
            <View className="flex-row items-center gap-1.5 border-t border-paper-line pt-2">
              <Icon name="check-circle" size={16} color={colors.green.ink} />
              <Text className="font-label text-label text-green-ink">Paid in full on {formatDate(b.paidInFullOn)}</Text>
            </View>
          ) : null}
        </Card>
        <Text className="text-center font-body text-small text-ink-muted">
          Payments go into the end of day of whoever takes the money. They are not new sales.
        </Text>
      </ScrollView>

      <BottomSheet visible={paying} onClose={() => setPaying(false)} title="Payment received" aside={`Owes ${formatKobo(b.owed)}`}>
        <NairaInput label={`How much did ${customer.name} pay?`} size="lg" value={amount} onChange={setAmount} autoFocus />
        <ChipGroup label="How did they pay?" options={METHODS} value={method} onChange={setMethod} />
        {check.problem === 'more-than-owed' ? (
          <StatusCard tone="red" title={`More than the ${formatKobo(b.owed)} they owe`} message="Check the amount. Give back any change." />
        ) : check.ok ? (
          <StatusCard
            tone={check.left === 0 ? 'green' : 'amber'}
            icon={check.left === 0 ? undefined : 'info'}
            title={check.left === 0 ? 'Paid in full' : `${formatKobo(check.left)} will still be owing`}
          />
        ) : null}
        <Button label={amount ? `Save ${formatKobo(amount)}` : 'Save'} disabled={!check.ok} onPress={save} />
      </BottomSheet>
    </SafeAreaView>
  );
}
