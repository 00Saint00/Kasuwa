import { Pressable, Text, View } from 'react-native';

import { colors } from '@/theme';

import { Icon, type IconName } from './Icon';

export type ChipOption<V extends string> = { value: V; label: string; icon?: IconName };

type ChipProps = {
  label: string;
  selected?: boolean;
  icon?: IconName;
  onPress?: () => void;
  role?: 'radio' | 'checkbox' | 'button';
};

/** Pill chip, 48dp tall. Selected = solid green with a tick for colour-blind users. */
export function Chip({ label, selected = false, icon, onPress, role = 'radio' }: ChipProps) {
  // A selected chip always shows a tick, so "chosen" never depends on colour alone.
  const iconName: IconName | undefined = selected ? 'check' : icon;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={role === 'button' ? undefined : { checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      className={`min-h-tap flex-row items-center gap-1.5 rounded-full px-4 ${
        selected ? 'bg-green' : 'border border-paper-line bg-paper-card active:bg-paper-sunk'
      }`}>
      {iconName ? <Icon name={iconName} size={18} color={selected ? colors.white : colors.ink.muted} /> : null}
      <Text className={`font-label text-label ${selected ? 'text-white' : 'text-ink'}`}>{label}</Text>
    </Pressable>
  );
}

type GroupProps<V extends string> = {
  /** Spoken name of the group, e.g. "How did they pay?". */
  label: string;
  options: readonly ChipOption<V>[];
  value: V | null;
  onChange: (value: V) => void;
};

/** One-choice chip row that wraps: shop type, payment type, filter, reason, expense category. */
export function ChipGroup<V extends string>({ label, options, value, onChange }: GroupProps<V>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-2">
      {options.map((o) => (
        <Chip key={o.value} label={o.label} icon={o.icon} selected={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </View>
  );
}

/**
 * Segmented control: Today / Week / Month / Quarter, List / Sheet, Sales log / Best and slow.
 * Fills the width; each segment is a 48dp tab.
 */
export function PeriodTabs<V extends string>({ label, options, value, onChange }: GroupProps<V>) {
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      className="flex-row gap-1 rounded-full border border-paper-line bg-paper-card p-1">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            className={`min-h-tap flex-1 flex-row items-center justify-center gap-1.5 rounded-full px-2 ${
              selected ? 'bg-green' : 'active:bg-paper-sunk'
            }`}>
            {o.icon ? <Icon name={o.icon} size={18} color={selected ? colors.white : colors.ink.muted} /> : null}
            <Text className={`font-label text-label ${selected ? 'text-white' : 'text-ink-muted'}`} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
