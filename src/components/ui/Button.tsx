import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, type PressableProps } from 'react-native';

import { colors } from '@/theme';

import { Icon, type IconName } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'amber' | 'danger' | 'danger-secondary' | 'link';
export type ButtonSize = 'md' | 'lg';

type VariantStyle = { base: string; pressed: string; text: string; icon: string };

const VARIANT: Record<ButtonVariant, VariantStyle> = {
  // Solid green, white label — the one main action on a screen.
  primary: { base: 'bg-green', pressed: 'bg-green-pressed', text: 'text-white', icon: colors.white },
  // 2dp green outline, green label.
  secondary: {
    base: 'bg-paper-card border-2 border-green',
    pressed: 'bg-green-tint border-2 border-green',
    text: 'text-green',
    icon: colors.green.DEFAULT,
  },
  // Amber with INK label (white on amber fails contrast). Used for the staff Record sale button.
  amber: { base: 'bg-amber', pressed: 'bg-amber-pressed', text: 'text-ink', icon: colors.ink.DEFAULT },
  // Destructive confirm, e.g. "Void sale" inside a confirm dialog.
  danger: { base: 'bg-red', pressed: 'bg-red-pressed', text: 'text-white', icon: colors.white },
  // Destructive but not final, e.g. "Flag it", "Void sale" on a detail screen.
  'danger-secondary': {
    base: 'bg-paper-card border-2 border-red',
    pressed: 'bg-red-tint border-2 border-red',
    text: 'text-red',
    icon: colors.red.DEFAULT,
  },
  // Text-only action, e.g. "Staff? Log in with PIN". Still a full 48dp tap target.
  link: { base: 'bg-transparent', pressed: 'bg-paper-sunk', text: 'text-green', icon: colors.green.DEFAULT },
};

const DISABLED: VariantStyle = {
  base: 'bg-paper-sunk',
  pressed: 'bg-paper-sunk',
  text: 'text-ink-disabled',
  icon: colors.ink.disabled,
};

type Props = Omit<PressableProps, 'children' | 'style'> & {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  /** Waiting for the internet: a spinner beside the label, and it can't be pressed again. */
  loading?: boolean;
  /** Stretch to the container's width (default). Set false for side-by-side buttons inside a flex row. */
  fullWidth?: boolean;
  className?: string;
};

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = true,
  className = '',
  accessibilityLabel,
  ...rest
}: Props) {
  const [pressed, setPressed] = useState(false);
  const inactive = disabled || loading;
  const v = inactive && !loading && variant !== 'link' ? DISABLED : VARIANT[variant];

  const height = variant === 'link' ? 'min-h-tap px-3' : size === 'lg' ? 'min-h-button-lg px-5' : 'min-h-button px-5';
  const textSize = size === 'lg' ? 'text-heading' : 'text-label';
  const iconSize = size === 'lg' ? 26 : 20;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      className={`${height} ${fullWidth ? 'self-stretch' : 'flex-1'} flex-row items-center justify-center gap-2 rounded-button ${
        pressed ? v.pressed : v.base
      } ${className}`}
      {...rest}>
      <View className="flex-row items-center justify-center gap-2">
        {loading ? (
          <ActivityIndicator size="small" color={v.icon} />
        ) : icon ? (
          <Icon name={icon} size={iconSize} color={v.icon} />
        ) : null}
        <Text className={`font-label ${textSize} ${v.text} text-center`} numberOfLines={2}>
          {label}
        </Text>
        {iconRight && !loading ? <Icon name={iconRight} size={iconSize} color={v.icon} /> : null}
      </View>
    </Pressable>
  );
}
