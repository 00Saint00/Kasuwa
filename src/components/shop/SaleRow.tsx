/** One sale in a list: time, items, how they paid, who sold it, and any flags the owner should notice. */
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Icon, NairaText, type IconName } from '@/components/ui';
import { hasPriceChange, paymentText, personName, saleItemsText, saleTotalOf, wasEdited } from '@/data/selectors';
import type { Sale, ShopData } from '@/data/types';
import { formatTime, relativeDay } from '@/lib/time';
import { colors } from '@/theme';

function Flag({ icon, label, tone }: { icon: IconName; label: string; tone: 'amber' | 'red' }) {
  return (
    <View className={`flex-row items-center gap-1 self-start rounded-full px-2 py-0.5 ${tone === 'red' ? 'bg-red-tint' : 'bg-amber-tint'}`}>
      <Icon name={icon} size={12} color={tone === 'red' ? colors.red.DEFAULT : colors.amber.ink} />
      <Text className={`font-label text-caption ${tone === 'red' ? 'text-red' : 'text-amber-ink'}`}>{label}</Text>
    </View>
  );
}

export function SaleRow({
  data,
  sale,
  now,
  first,
  showDay = false,
  showStaff = true,
}: {
  data: ShopData;
  sale: Sale;
  now: Date;
  first: boolean;
  showDay?: boolean;
  showStaff?: boolean;
}) {
  const flags = [
    hasPriceChange(sale) ? 'price changed' : '',
    wasEdited(sale) ? 'edited' : '',
    sale.voidRequest && !sale.voided ? 'cancel asked' : '',
    sale.changeRequest && !sale.voided ? 'change asked' : '',
    sale.voided ? 'cancelled' : '',
  ].filter(Boolean);
  const who = showStaff ? ` · ${personName(data, sale.staffId)}` : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${formatTime(sale.at)}, ${saleItemsText(data, sale)}, ${paymentText(sale)}${who}${flags.length ? `, ${flags.join(', ')}` : ''}`}
      onPress={() => router.push({ pathname: '/sale/[id]', params: { id: sale.id } })}
      className={`min-h-tap flex-row gap-3 px-card py-3 active:bg-paper-sunk ${first ? '' : 'border-t border-paper-line'}`}>
      <View className="w-14">
        <Text className="font-label text-label text-ink">{formatTime(sale.at)}</Text>
        {showDay ? <Text className="font-body text-caption text-ink-muted">{relativeDay(sale.at, now)}</Text> : null}
      </View>
      <View className="flex-1 gap-1">
        <Text className={`font-body-semibold text-body ${sale.voided ? 'text-ink-muted line-through' : 'text-ink'}`} numberOfLines={2}>
          {saleItemsText(data, sale)}
        </Text>
        <Text className="font-body text-small text-ink-muted">
          {paymentText(sale)}
          {who}
          {sale.voided ? ' · Cancelled' : ''}
        </Text>
        {flags.length && !sale.voided ? (
          <View className="flex-row flex-wrap gap-1.5">
            {hasPriceChange(sale) ? <Flag icon="tag" label="Price changed" tone="amber" /> : null}
            {wasEdited(sale) ? <Flag icon="edit" label="Edited" tone="amber" /> : null}
            {sale.voidRequest ? <Flag icon="minus-circle" label="Cancel asked" tone="red" /> : null}
            {sale.changeRequest ? <Flag icon="edit" label="Change asked" tone="amber" /> : null}
          </View>
        ) : null}
      </View>
      <NairaText amount={saleTotalOf(sale)} size="label" tone={sale.voided ? 'muted' : 'ink'} />
    </Pressable>
  );
}
