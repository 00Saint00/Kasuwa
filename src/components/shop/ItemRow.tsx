import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import type { StockLevel } from '@/domain';
import { colors } from '@/theme';

/** "32 left", "⚠ 8 left · Low", "⊘ 0 left · Out" — level always shown with an icon AND words. */
export function StockBadge({ pieces, level }: { pieces: number; level: StockLevel }) {
  if (level === 'ok') return <Text className="font-body text-small text-ink-muted">{pieces} left</Text>;
  const out = level === 'out';
  return (
    <View
      className={`flex-row items-center gap-1 rounded-full px-2 py-0.5 ${out ? 'bg-red-tint' : 'bg-amber-tint'}`}>
      <Icon name={out ? 'alert-circle' : 'alert-triangle'} size={14} color={out ? colors.red.ink : colors.amber.ink} />
      <Text className={`font-label text-caption ${out ? 'text-red-ink' : 'text-amber-ink'}`}>
        {Math.max(pieces, 0)} left · {out ? 'Out' : 'Low'}
      </Text>
    </View>
  );
}

/** The little box icon in front of every product. */
export function ItemIcon({ dim = false }: { dim?: boolean }) {
  return (
    <View className={`h-10 w-10 items-center justify-center rounded-sm ${dim ? 'bg-paper-sunk' : 'bg-amber-tint'}`}>
      <Icon name="stock" size={20} color={dim ? colors.ink.disabled : colors.amber.ink} />
    </View>
  );
}

/** Family heading in grouped lists: "Indomie ........ 3 items". */
/**
 * A family's name over its items. With `onToggle` it folds: tap to show or hide the items, so a long list stays
 * short. `note` shows beside the count, like "1 low", so a folded family still says when it needs a look.
 */
export function FamilyHeader({
  name,
  count,
  open,
  onToggle,
  note,
}: {
  name: string;
  count: number;
  open?: boolean;
  onToggle?: () => void;
  note?: string;
}) {
  const items = `${count} ${count === 1 ? 'item' : 'items'}`;
  if (!onToggle) {
    return (
      <View className="flex-row items-baseline justify-between pt-2">
        <Text accessibilityRole="header" className="font-label text-label text-green-ink">
          {name}
        </Text>
        <Text className="font-body text-small text-ink-muted">{items}</Text>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !!open }}
      accessibilityLabel={`${name}, ${items}${note ? `, ${note}` : ''}. ${open ? 'Tap to hide' : 'Tap to show'}`}
      onPress={onToggle}
      className="min-h-tap flex-row items-center gap-2 rounded-card border border-paper-line bg-paper-card px-card active:bg-paper-sunk">
      <Text className="flex-1 font-label text-label text-green-ink">{name}</Text>
      {note ? <Text className="font-label text-small text-amber-ink">{note}</Text> : null}
      <Text className="font-body text-small text-ink-muted">{items}</Text>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.ink.muted} />
    </Pressable>
  );
}

type RowProps = {
  title: string;
  subtitle?: string;
  pieces: number;
  level: StockLevel;
  onPress: () => void;
};

/** Stock list row: tap to open the product. */
export function StockRow({ title, subtitle, pieces, level, onPress }: RowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${Math.max(pieces, 0)} left${level === 'ok' ? '' : level === 'low' ? ', running low' : ', out of stock'}`}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 rounded-card border border-paper-line bg-paper-card px-3 py-2 active:bg-paper-sunk">
      <ItemIcon dim={level === 'out'} />
      <View className="flex-1">
        <Text className="font-body-semibold text-body text-ink" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text className="font-body text-small text-ink-muted">{subtitle}</Text> : null}
      </View>
      <StockBadge pieces={pieces} level={level} />
    </Pressable>
  );
}
