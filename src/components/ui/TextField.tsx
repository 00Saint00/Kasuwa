import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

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
  /** Small text at the right inside the field — "Lowest ₦280", "how it is sold in the shop". */
  suffix?: string;
  /** "lg" for the big amount fields (Add expense, Change price). */
  size?: 'md' | 'lg';
};

/** Labelled text field. 56dp tall, 2dp green border when focused, red with an icon on error. */
export function TextField({ label, helper, error, prefix, suffix, size = 'md', onFocus, onBlur, ...input }: FieldProps) {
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
          placeholderTextColor={colors.ink.muted}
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
