import { useState } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

import { formatKobo } from '@/lib/naira';
import { colors } from '@/theme';

import { Icon } from './Icon';

type FieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Help under the field, e.g. "Use the number your customers already call." */
  helper?: string;
  /** Error words replace the helper and turn the field red (with an icon, never colour alone). */
  error?: string;
  /** Fixed text inside the field, before the input — "+234", "₦". */
  prefix?: string;
  /** Small text at the right inside the field — "per piece", "how it is sold in the shop". */
  suffix?: string;
  /** "lg" for the big amount fields (Add expense, Change price). */
  size?: 'md' | 'lg';
  /** A button at the right inside the field, e.g. the eye on a password. */
  action?: React.ReactNode;
};

/** Labelled text field. 56dp tall, 2dp green border when focused, red with an icon on error. */
export function TextField({ label, helper, error, prefix, suffix, size = 'md', action, onFocus, onBlur, ...input }: FieldProps) {
  const [focused, setFocused] = useState(false);

  const border = error ? 'border-2 border-red' : focused ? 'border-2 border-green' : 'border border-paper-line';
  const textSize = size === 'lg' ? 'font-display text-title' : 'font-body text-body';

  return (
    <View className="gap-1.5">
      <Text className="font-label text-label text-ink">{label}</Text>
      <View className={`min-h-button flex-row items-center gap-2 rounded-field bg-paper-card px-4 ${border}`}>
        {prefix ? <Text className={`${size === 'lg' ? 'font-display text-title' : 'font-label text-label'} text-ink`}>{prefix}</Text> : null}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? helper}
          placeholderTextColor={colors.ink.disabled}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={`min-h-tap flex-1 py-2 text-ink ${textSize}`}
          {...input}
        />
        {suffix ? <Text className="font-body text-small text-ink-muted">{suffix}</Text> : null}
        {action}
      </View>
      {error ? (
        <View accessibilityLiveRegion="polite" className="flex-row items-start gap-1.5">
          <Icon name="alert-circle" size={18} color={colors.red.DEFAULT} />
          <Text className="flex-1 font-body-semibold text-small text-red">{error}</Text>
        </View>
      ) : helper ? (
        <Text className="font-body text-small text-ink-muted">{helper}</Text>
      ) : null}
    </View>
  );
}

type NairaInputProps = Omit<FieldProps, 'value' | 'onChange' | 'onChangeText' | 'prefix' | 'keyboardType'> & {
  /** Whole kobo (whole naira only — people type naira), or null when empty. */
  value: number | null;
  onChange: (value: number | null) => void;
};

/** Money field: ₦ prefix, number pad, shows 12,500 with commas as you type. */
export function NairaInput({ value, onChange, ...rest }: NairaInputProps) {
  return (
    <TextField
      {...rest}
      prefix="₦"
      keyboardType="number-pad"
      inputMode="numeric"
      value={value === null ? '' : formatKobo(value, { symbol: false, kobo: 'never' })}
      onChangeText={(t) => {
        const digits = t.replace(/[^0-9]/g, '').slice(0, 10);
        onChange(digits === '' ? null : parseInt(digits, 10) * 100);
      }}
    />
  );
}

type PasswordFieldProps = Omit<FieldProps, 'secureTextEntry' | 'action'>;

/** Password field with an eye button: tap to see what you typed, tap again to hide it. Hidden to start with. */
export function PasswordField(props: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      secureTextEntry={!shown}
      action={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? 'Hide password' : 'Show password'}
          onPress={() => setShown((s) => !s)}
          hitSlop={8}
          className="-mr-2 h-tap w-tap items-center justify-center rounded-sm active:bg-paper-sunk">
          <Icon name={shown ? 'eye-off' : 'eye'} size={22} color={colors.ink.muted} />
        </Pressable>
      }
    />
  );
}
