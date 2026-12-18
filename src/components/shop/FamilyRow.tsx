import { Pressable, Text } from 'react-native';

import { Icon } from '@/components/ui';
import { colors } from '@/theme';

/** One family in a "Which family?" sheet: its name, how many items, and a tick when chosen. */
export function FamilyRow({
  label,
  aside,
  selected,
  icon,
  onPress,
}: {
  label: string;
  aside?: string;
  selected?: boolean;
  icon?: 'plus';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={aside ? `${label}, ${aside}` : label}
      onPress={onPress}
      className={`min-h-tap flex-row items-center gap-2 rounded-card border px-card ${
        selected ? 'border-green bg-green-tint' : 'border-paper-line bg-paper-card'
      } active:bg-paper-sunk`}>
      {icon ? <Icon name={icon} size={18} color={colors.green.ink} /> : null}
      <Text className={`flex-1 font-body-semibold text-body ${icon ? 'text-green-ink' : 'text-ink'}`}>{label}</Text>
      {aside ? <Text className="font-body text-small text-ink-muted">{aside}</Text> : null}
      {selected ? <Icon name="check" size={18} color={colors.green.ink} /> : null}
    </Pressable>
  );
}
