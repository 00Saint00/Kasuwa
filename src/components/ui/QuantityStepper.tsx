import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { colors } from '@/theme';

import { Icon } from './Icon';

type Props = {
  value: number;
  onChange: (next: number) => void;
  /** What is being counted, for screen readers — e.g. "Cartons of Indomie Chicken 70g". */
  label: string;
  min?: number;
  max?: number;
  step?: number;
  /** "lg" for counting screens (stock check), "md" inside cart rows. */
  size?: 'md' | 'lg';
  className?: string;
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * − [ 12 ] +  with 48dp buttons. The number can also be typed, for big counts like "137".
 * TalkBack users can swipe up/down on it to change the value (adjustable role).
 */
export function QuantityStepper({
  value,
  onChange,
  label,
  min = 0,
  max = 99999,
  step = 1,
  size = 'md',
  className = '',
}: Props) {
  // Typed text only exists while the field is being edited; otherwise the field shows `value`.
  const [draft, setDraft] = useState<string | null>(null);

  const set = (n: number) => onChange(clamp(n, min, max));
  const canDown = value > min;
  const canUp = value < max;

  const btn = size === 'lg' ? 'h-14 w-14' : 'h-tap w-tap';
  // Fixed width: a TextInput otherwise takes the browser's default input width on web and pushes + off screen.
  // Wide enough for 5 digits at each size.
  const num = size === 'lg' ? 'text-display w-24' : 'text-title w-16';

  const commit = () => {
    if (draft === null) return;
    const n = parseInt(draft.replace(/[^0-9]/g, ''), 10);
    if (!Number.isNaN(n)) set(n);
    setDraft(null);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value, text: String(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      className={`flex-row items-center gap-2 self-start rounded-full border border-paper-line bg-paper-card p-1 ${className}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`One less. ${label}`}
        disabled={!canDown}
        onPress={() => set(value - step)}
        className={`${btn} items-center justify-center rounded-full ${canDown ? 'bg-green-tint active:bg-green-line' : 'bg-paper-sunk'}`}>
        <Icon name="minus" size={22} color={canDown ? colors.green.ink : colors.ink.disabled} />
      </Pressable>

      <TextInput
        value={draft ?? String(value)}
        onFocus={() => setDraft(String(value))}
        onChangeText={setDraft}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="number-pad"
        returnKeyType="done"
        selectTextOnFocus
        maxLength={5}
        accessibilityLabel={label}
        className={`${num} p-0 text-center font-display text-ink`}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`One more. ${label}`}
        disabled={!canUp}
        onPress={() => set(value + step)}
        className={`${btn} items-center justify-center rounded-full ${canUp ? 'bg-green-tint active:bg-green-line' : 'bg-paper-sunk'}`}>
        <Icon name="plus" size={22} color={canUp ? colors.green.ink : colors.ink.disabled} />
      </Pressable>
    </View>
  );
}
