/**
 * Screen 18 / 55 — Sale detail. Staff can fix their own sale today or ask the owner to void it.
 * The owner sees every fix (what it was before, who, why) and any void request, and is the only one who voids.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BottomSheet,
  Button,
  Card,
  ChipGroup,
  ConfirmDialog,
  EmptyState,
  Icon,
  NairaText,
  ScreenHeader,
  StatusCard,
  useToast,
} from '@/components/ui';
import { editReasonLabel, reasonLabel, VOID_REASONS, voidReasonLabel } from '@/data/labels';
import { balanceOf, findCustomer, findItem, isHandedOver, itemTitle, methodLabel, paymentText, personName, saleChangeText, saleTotalOf } from '@/data/selectors';
import { canEditSale, describeSaleEdit, type VoidRequestReason } from '@/domain';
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
  const { data, voidSale, requestVoid, declineVoidRequest } = useShop();
  const { role, personId } = useSession();
  const now = useNow();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [asking, setAsking] = useState(false);
  const [askReason, setAskReason] = useState<VoidRequestReason | null>(null);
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
  const byOwner = role === 'owner';
  const canFix = canEditSale({ sale, personId, byOwner, now, handoverSent: isHandedOver(data, sale) }).ok;
  const edits = sale.edits ?? [];
  const request = sale.voided ? undefined : sale.voidRequest;
  const customer = findCustomer(data, sale.customerId);
  const owedNow = customer ? balanceOf(data, customer).owed : 0;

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

        {request ? (
          <StatusCard
            tone="red"
            icon="minus-circle"
            title={byOwner ? `${personName(data, request.byId)} asked you to void this sale` : 'You asked the owner to void this sale'}
            message={`${voidReasonLabel(request.reason)} · ${formatTime(request.at)}${byOwner ? '' : '. It stays in your total until the owner voids it.'}`}
          />
        ) : null}

        {edits.length ? (
          <Card title={edits.length === 1 ? 'Fixed after the sale' : `Fixed ${edits.length} times after the sale`}>
            {edits.map((e, i) => {
              const after = edits[i + 1]?.before ?? { lines: sale.lines, payments: sale.payments };
              return (
                <View key={i} className={`gap-1 ${i ? 'border-t border-paper-line pt-2' : ''}`}>
                  <View className="flex-row items-center gap-1.5">
                    <Icon name="edit" size={14} color={colors.amber.ink} />
                    <Text className="font-label text-label text-amber-ink">
                      {personName(data, e.byId)} · {formatTime(e.at)} · {editReasonLabel(e.reason)}
                    </Text>
                  </View>
                  {describeSaleEdit(e.before, after).map((c, k) => (
                    <Text key={k} className="font-body text-body text-ink">
                      {saleChangeText(data, c)}
                    </Text>
                  ))}
                </View>
              );
            })}
          </Card>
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
          {customer ? (
            <Button
              label={`${customer.name} · ${owedNow ? `owes ${formatKobo(owedNow)} in all` : 'paid in full'}`}
              variant="link"
              iconRight="chevron-right"
              onPress={() => router.push({ pathname: '/customer/[id]', params: { id: customer.id } })}
            />
          ) : null}
        </Card>

        {canFix ? (
          <Button
            label="Fix this sale"
            variant="secondary"
            icon="edit"
            onPress={() => router.push({ pathname: '/fix-sale/[id]', params: { id: sale.id } })}
          />
        ) : null}
        {byOwner && !sale.voided ? (
          <Button label="Void sale" variant="danger-secondary" onPress={() => setConfirming(true)} />
        ) : null}
        {byOwner && request ? (
          <Button
            label="Keep sale, say no"
            variant="link"
            onPress={() => {
              declineVoidRequest(sale.id);
              toast.show('Sale kept');
            }}
          />
        ) : null}
        {!byOwner && canFix && !request ? (
          <Button label="Ask owner to void" variant="danger-secondary" onPress={() => setAsking(true)} />
        ) : null}
        {!byOwner && !canFix && !sale.voided && isHandedOver(data, sale) ? (
          <StatusCard tone="grey" icon="lock" title="In your end of day" message="You sent this sale to the owner, so it can't be changed here. Ask the owner if something is wrong." />
        ) : null}
        {!byOwner ? (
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
          voidSale(sale.id, request ? `Voided by the owner · ${personName(data, request.byId)} asked: ${voidReasonLabel(request.reason)}` : 'Voided by the owner');
          setConfirming(false);
          toast.show('Sale voided');
        }}
      />

      <BottomSheet visible={asking} onClose={() => setAsking(false)} title="Ask owner to void" aside={formatKobo(total)}>
        <Text className="font-body text-body text-ink-muted">
          The owner decides. Until they void it, the sale stays in your total for today.
        </Text>
        <Text className="font-label text-label text-ink">Why? (required)</Text>
        <ChipGroup label="Why should it be voided?" options={VOID_REASONS} value={askReason} onChange={setAskReason} />
        <Button
          label="Send to owner"
          disabled={!askReason}
          onPress={() => {
            if (!askReason) return;
            requestVoid(sale.id, personId, askReason);
            setAsking(false);
            toast.show('Sent. The owner will decide.');
          }}
        />
      </BottomSheet>
    </SafeAreaView>
  );
}
