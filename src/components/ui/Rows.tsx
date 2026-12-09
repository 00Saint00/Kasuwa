import { Pressable, Switch, Text, View } from 'react-native';

import { colors } from '@/theme';

import { Icon, type IconName } from './Icon';

/** On/off setting with its words: "Let staff change prices — They must choose a reason". The whole row is the switch. */
export function SwitchRow({
  label,
  helper,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  helper?: string;
  value: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={helper}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      className="min-h-tap flex-row items-center gap-3 rounded-card border border-paper-line bg-paper-card px-card py-3 active:bg-paper-sunk">
      <View className="flex-1">
        <Text className={`font-label text-label ${disabled ? 'text-ink-disabled' : 'text-ink'}`}>{label}</Text>
        {helper ? <Text className="font-body text-small text-ink-muted">{helper}</Text> : null}
      </View>
      {/* The row handles the tap; the switch only shows the state. */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Switch
          value={value}
          disabled={disabled}
          trackColor={{ false: colors.grey.line, true: colors.green.DEFAULT }}
          thumbColor={colors.white}
          ios_backgroundColor={colors.grey.line}
        />
      </View>
    </Pressable>
  );
}

/** One row in a list of places to go (More, settings): icon, words, a figure at the right, chevron. */
export function MenuRow({
  icon,
  label,
  value,
  onPress,
  first = false,
}: {
  icon: IconName;
  label: string;
  /** Small figure at the right: "₦29,200", "Dec", "12 of 40". */
  value?: string;
  onPress: () => void;
  /** No line above the first row in a group. */
  first?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={onPress}
      className={`min-h-tap flex-row items-center gap-3 px-card py-3 active:bg-paper-sunk ${first ? '' : 'border-t border-paper-line'}`}>
      <View className="h-9 w-9 items-center justify-center rounded-sm bg-paper-sunk">
        <Icon name={icon} size={20} color={colors.ink.muted} />
      </View>
      <Text className="flex-1 font-label text-label text-ink">{label}</Text>
      {value ? <Text className="font-body text-small text-ink-muted">{value}</Text> : null}
      <Icon name="chevron-right" size={20} color={colors.ink.muted} />
    </Pressable>
  );
}

/** White card that holds MenuRows. */
export function MenuGroup({ children }: { children: React.ReactNode }) {
  return <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">{children}</View>;
}
