/** Four dots and big number keys. Its own keys, not the phone's keyboard, so nothing gets covered. */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { colors } from '@/theme';

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];
const KEY = 'h-16 w-20 items-center justify-center rounded-card';

/** `onPin` gets the four numbers; the dots empty again afterwards. */
export function PinPad({ onPin, disabled = false }: { onPin: (pin: string) => void | Promise<void>; disabled?: boolean }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const off = disabled || busy;

  const press = async (n: string) => {
    if (off || pin.length >= 4) return;
    const next = pin + n;
    setPin(next);
    if (next.length < 4) return;
    setBusy(true);
    try {
      await onPin(next);
    } finally {
      setPin('');
      setBusy(false);
    }
  };

  const key = (n: string) => (
    <Pressable
      key={n}
      accessibilityRole="button"
      accessibilityLabel={n}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => press(n)}
      className={`${KEY} border border-paper-line bg-paper-card active:bg-green-tint`}>
      <Text className={`font-display text-title ${disabled ? 'text-ink-disabled' : 'text-ink'}`}>{n}</Text>
    </Pressable>
  );

  return (
    <View className="items-center gap-5">
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${pin.length} of 4 numbers typed`} className="flex-row gap-4 py-1">
        {[0, 1, 2, 3].map((i) => (
          <View key={i} className={`h-4 w-4 rounded-full border-2 ${i < pin.length ? 'border-green bg-green' : 'border-ink-muted bg-paper'}`} />
        ))}
      </View>
      <View className="gap-2">
        {ROWS.map((r) => (
          <View key={r[0]} className="flex-row gap-3">
            {r.map(key)}
          </View>
        ))}
        <View className="flex-row gap-3">
          <View className={KEY} />
          {key('0')}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete the last number"
            disabled={off || !pin}
            onPress={() => setPin((p) => p.slice(0, -1))}
            className={`${KEY} active:bg-paper-sunk`}>
            <Icon name="backspace" size={26} color={pin ? colors.ink.DEFAULT : colors.ink.disabled} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
