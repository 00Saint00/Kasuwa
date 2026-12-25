import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { colors } from '@/theme';

import { Icon } from './Icon';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** Spoken name, e.g. "Search stock". */
  label: string;
  autoFocus?: boolean;
};

/** Search box with a magnifier and a clear (×) button. 56dp tall, green border while typing. */
export function SearchField({ value, onChangeText, placeholder, label, autoFocus }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <View
      className={`min-h-button flex-row items-center gap-2 rounded-field bg-paper-card pl-4 ${
        focused ? 'border-2 border-green' : 'border border-paper-line'
      }`}>
      <Icon name="search" size={20} color={colors.ink.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.ink.disabled}
        accessibilityLabel={label}
        accessibilityRole="search"
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="min-h-tap flex-1 py-2 font-body text-body text-ink"
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}
          className="h-tap w-tap items-center justify-center rounded-full active:bg-paper-sunk">
          <Icon name="x" size={20} color={colors.ink.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}
