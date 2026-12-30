/** PIN and fingerprint: turn the lock on, change the PIN, allow or stop fingerprint. Only for this phone. */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PinPad } from '@/components/lock/PinPad';
import { PinSetup } from '@/components/lock/PinSetup';
import { Button, ScreenHeader, StatusCard, SwitchRow, useToast } from '@/components/ui';
import { triesLeft } from '@/domain';
import { useLock } from '@/lib/lock';

type Step = 'look' | 'choose' | 'check-to-change' | 'check-to-stop';

export default function PinLockScreen() {
  const { saved, sensor, openWithPin, setFingerprint, noPin } = useLock();
  const toast = useToast();
  const [step, setStep] = useState<Step>('look');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = saved?.kind === 'pin' ? saved : null;
  const word = sensor === 'face' ? 'face' : 'fingerprint';

  const go = (to: Step) => {
    setProblem(null);
    setStep(to);
  };

  // Whoever is holding an open phone still can't change or stop the PIN without knowing it.
  const check = async (pin: string) => {
    setProblem(null);
    const left = lock ? triesLeft(lock) - 1 : 0;
    if (!(await openWithPin(pin).catch(() => false))) {
      if (left > 0) setProblem(`Wrong PIN. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
      else go('look');
      return;
    }
    if (step === 'check-to-change') return go('choose');
    try {
      await noPin();
      toast.show('PIN turned off');
      go('look');
    } catch {
      setProblem('This phone could not turn the PIN off. Try again.');
    }
  };

  const finger = async (on: boolean) => {
    setBusy(true);
    setProblem(null);
    const ok = await setFingerprint(on).catch(() => false);
    setBusy(false);
    if (!ok) setProblem(on ? `Your ${word} was not turned on. You can try again.` : 'That did not work. Try again.');
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3">
        <ScreenHeader title="PIN and fingerprint" back />

        {step === 'choose' ? (
          <>
            <PinSetup
              onDone={() => {
                toast.show('PIN saved');
                go('look');
              }}
            />
            <Button label="Cancel" variant="link" onPress={() => go('look')} />
          </>
        ) : step !== 'look' && lock ? (
          <>
            <Text accessibilityRole="header" className="text-center font-display text-title text-ink">
              Type your PIN now
            </Text>
            {problem ? <StatusCard tone="red" title={problem} /> : null}
            <PinPad onPin={check} />
            <Button label="Cancel" variant="link" onPress={() => go('look')} />
          </>
        ) : lock ? (
          <>
            <StatusCard tone="green" icon="lock" title="Your PIN is on" message="Ṣówóná asks for it when you open the app, or after 5 minutes away." />
            {problem ? <StatusCard tone="red" title={problem} /> : null}
            {sensor ? (
              <SwitchRow
                label={`Open with my ${word}`}
                helper={`Any ${word} saved on this phone will open it. Your PIN still works.`}
                value={lock.fingerprint}
                disabled={busy}
                onChange={finger}
              />
            ) : (
              <Text className="font-body text-small text-ink-muted">
                To use a fingerprint, add one in your phone’s own settings first. Some phones don’t have a fingerprint sensor.
              </Text>
            )}
            <Button label="Change my PIN" variant="secondary" icon="edit" onPress={() => go('check-to-change')} />
            <Button label="Turn off the PIN" variant="link" onPress={() => go('check-to-stop')} />
          </>
        ) : (
          <View className="gap-4">
            <StatusCard
              tone="grey"
              icon="lock"
              title="No PIN on this phone"
              message="Anyone holding this phone can open your shop. A 4-number PIN stops them."
            />
            <Button label="Choose a PIN" onPress={() => go('choose')} />
            <Button label="Go back" variant="link" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
