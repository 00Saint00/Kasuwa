/** Screen 18 / 55 — Sale detail. Owner can void (with a reason, logged). Staff can only look. */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, ConfirmDialog, EmptyState, Icon, NairaText, ScreenHeader, StatusCard, useToast } from '@/components/ui';
import { reasonLabel } from '@/data/labels';
import { findItem, itemTitle, methodLabel, paymentText, personName, saleTotalOf } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatDate, formatTime, relativeDay } from '@/lib/time';
import { colors } from '@/theme';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View className="min-h-8 flex-row items-center justify-between gap-3">
      <Text className="font-body text-body text-ink-muted">{label}</Text>
      {typeof children === 'string' ? <Text className="font-body-semibold text-body text-ink">{children}</Text> : children}
    </View>
  );
}

export default function SaleDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, voidSale } = useShop();
  const { role } = useSession();
  const now = useNow();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const sale = data.sales.find((s) => s.id === id);

  if (!sale) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Sale" back />
        <EmptyState icon="sales" title="Sale not found" />
      </SafeAreaView>
    );
  }

  const total = saleTotalOf(sale);
  const changed = sale.lines.filter((l) => l.unitPrice !== l.listPrice);

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Sale" back aside={formatTime(sale.at)} />

        <View className={`gap-1 rounded-card p-card ${sale.voided ? 'bg-grey-tint' : 'bg-green'}`}>
          <Text className={`font-body-semibold text-small ${sale.voided ? 'text-ink-muted' : 'text-white'}`}>Sale total</Text>
          <NairaText amount={total} size="display" tone={sale.voided ? 'muted' : 'white'} />
          <View className="flex-row items-center gap-1.5">
            <Icon name={sale.synced ? 'check-circle' : 'wifi-off'} size={16} color={sale.voided ? colors.ink.muted : colors.white} />
            <Text className={`font-body-semibold text-small ${sale.voided ? 'text-ink-muted' : 'text-white'}`}>
              {paymentText(sale)} · {sale.synced ? `synced ${formatTime(sale.at)}` : 'saved on this phone, will sync'}
            </Text>
          </View>
        </View>

        {sale.voided ? (
          <StatusCard tone="grey" icon="minus-circle" title="This sale was voided" message={sale.voidReason ?? 'It is left out of every total.'} />
        ) : null}

        {changed.map((l) => {
          const item = findItem(data, l.itemId);
          return (
            <StatusCard
              key={l.itemId}
              tone="amber"
              icon="tag"
              title={`Price changed ${formatKobo(l.listPrice)} → ${formatKobo(l.unitPrice)}`}
              message={`${item ? itemTitle(data, item) : 'Item'} · ${reasonLabel(l.priceChangeReason) ?? 'No reason'} · ${personName(data, sale.staffId)}`}
            />
          );
        })}

        <Card>
          <Row label="When">{`${relativeDay(sale.at, now)}, ${formatDate(sale.at)} · ${formatTime(sale.at)}`}</Row>
          <Row label="Staff">{personName(data, sale.staffId)}</Row>
        </Card>

        <Card title="Items sold">
          {sale.lines.map((l) => {
            const item = findItem(data, l.itemId);
            return (
              <View key={l.itemId} className="flex-row items-center justify-between gap-3">
                <View className="flex-1">
                  <Text className="font-body-semibold text-body text-ink">{item ? itemTitle(data, item) : 'Item'}</Text>
                  <Text className="font-body text-small text-ink-muted">
                    {l.qty} × {formatKobo(l.unitPrice)}
                    {l.unitPrice !== l.listPrice ? ` (was ${formatKobo(l.listPrice)})` : ''}
                  </Text>
                </View>
                <NairaText amount={l.qty * l.unitPrice} size="label" />
              </View>
            );
          })}
        </Card>

        <Card title="How they paid">
          {sale.payments.map((p) => (
            <Row key={p.method} label={methodLabel(p.method)}>
              <NairaText amount={p.amount} size="label" />
            </Row>
          ))}
        </Card>

        {role === 'owner' && !sale.voided ? (
          <Button label="Void sale" variant="danger-secondary" onPress={() => setConfirming(true)} />
        ) : null}
        {role !== 'owner' ? (
          <Text className="text-center font-body text-small text-ink-muted">Only you and the owner can see this sale.</Text>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirming}
        title="Void this sale?"
        message={`The ${formatKobo(total)} sale will leave today's totals and ${personName(data, sale.staffId)}'s figures, and the pieces go back on the shelf. This is saved in the log with your name.`}
        cancelLabel="Keep sale"
        confirmLabel="Void sale"
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          voidSale(sale.id, 'Voided by the owner');
          setConfirming(false);
          toast.show('Sale voided');
        }}
      />
    </SafeAreaView>
  );
}
