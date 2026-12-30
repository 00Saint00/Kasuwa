/** Choose a PIN, type it again, then (only if this phone has a sensor) ask about fingerprint. */
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Icon, StatusCard } from '@/components/ui';
import { checkPin } from '@/domain';
import { useLock } from '@/lib/lock';
import { colors } from '@/theme';

import { PinPad } from './PinPad';

export function PinSetup({ onDone }: { onDone: () => void }) {
  const { sensor, saved, setPin, setFingerprint } = useLock();
  const [first, setFirst] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const word = sensor === 'face' ? 'face' : 'fingerprint';

  const take = async (pin: string) => {
    setProblem(null);
    if (first === null) {
      if (checkPin(pin, pin)) setProblem('That one is easy to guess. Choose another, not like 1111 or 1234.');
      else setFirst(pin);
      return;
    }
    if (checkPin(first, pin)) {
      setFirst(null);
      setProblem('Those two were not the same. Choose your PIN again.');
      return;
    }
    try {
      await setPin(pin);
    } catch {
      setFirst(null);
      setProblem('This phone could not save the PIN. Try again.');
      return;
    }
    if (sensor && !(saved?.kind === 'pin' && saved.fingerprint)) setAsking(true);
    else onDone();
  };

  const allow = async () => {
    setBusy(true);
    setProblem(null);
    const ok = await setFingerprint(true).catch(() => false);
    setBusy(false);
    if (ok) onDone();
    else setProblem(`That didn't work. Try again, or carry on with your PIN.`);
  };

  if (asking) {
    return (
      <View className="gap-4">
        <View className="h-16 w-16 items-center justify-center self-center rounded-full bg-green-tint">
          <Icon name={sensor === 'face' ? 'face' : 'fingerprint'} size={34} color={colors.green.ink} />
        </View>
        <Text accessibilityRole="header" className="text-center font-display text-title text-ink">
          Use your {word} too?
        </Text>
        <Text className="text-center font-body text-body text-ink-muted">
          Your PIN is saved. Your {word} can open Ṣówóná as well, and your PIN still works. Any {word} saved on this phone will open it.
        </Text>
        {problem ? <StatusCard tone="red" title={problem} /> : null}
        <Button label={`Yes, use my ${word}`} loading={busy} onPress={allow} />
        <Button label="No, just my PIN" variant="link" disabled={busy} onPress={onDone} />
      </View>
    );
  }

  return (
    <View className="gap-4">
      <Text accessibilityRole="header" className="text-center font-display text-title text-ink">
        {first === null ? 'Choose a 4-number PIN' : 'Type it again'}
      </Text>
      {problem ? (
        <StatusCard tone="red" title={problem} />
      ) : (
        <Text className="text-center font-body text-body text-ink-muted">
          {first === null ? 'You type it to open Ṣówóná on this phone. Don’t share it.' : 'So we know it is right.'}
        </Text>
      )}
      <PinPad key={first === null ? 'first' : 'again'} onPin={take} />
    </View>
  );
}
