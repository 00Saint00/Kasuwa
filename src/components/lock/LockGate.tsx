/**
 * Covers the app while it is locked, and once after signing in asks if they want a PIN. The shop stays open
 * underneath, so a sale somebody was in the middle of is still there afterwards.
 */
import { useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Icon, PasswordField, StatusCard } from '@/components/ui';
import { triesLeft } from '@/domain';
import { useAccount } from '@/lib/account';
import { useLock } from '@/lib/lock';
import { colors } from '@/theme';

import { PinPad } from './PinPad';
import { PinSetup } from './PinSetup';

export function LockGate({ children }: { children: React.ReactNode }) {
  const { status } = useAccount();
  const { saved, locked } = useLock();
  // Its own switch: a PIN is saved before the fingerprint question, and the page has to stay for that.
  const [offering, setOffering] = useState(false);
  if (status === 'signed-in' && saved === null && !offering) setOffering(true);
  if (status !== 'signed-in' && offering) setOffering(false);

  const inShop = status === 'signed-in' || status === 'demo';
  // A blank page for the moment it takes to find out, so the shop never flashes past.
  const screen = !inShop ? null : saved === undefined ? 'wait' : locked ? 'locked' : offering ? 'offer' : null;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }} aria-hidden={screen !== null} importantForAccessibility={screen ? 'no-hide-descendants' : 'auto'}>
        {children}
      </View>
      {screen ? (
        <View className="absolute inset-0 bg-paper" accessibilityViewIsModal>
          <BackLeaves />
          {screen === 'locked' ? <LockScreen /> : screen === 'offer' ? <Offer onDone={() => setOffering(false)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The phone's back button leaves the app: it must not work the screen underneath. */
function BackLeaves() {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      BackHandler.exitApp();
      return true;
    });
    return () => sub.remove();
  }, []);
  return null;
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow justify-center gap-4 px-gutter py-6" keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

function LockScreen() {
  const account = useAccount();
  const { saved, sensor, openWithPin, openWithFingerprint, forgetPin } = useLock();
  const lock = saved?.kind === 'pin' ? saved : null;
  const left = lock ? triesLeft(lock) : 0;
  const withFinger = Boolean(lock?.fingerprint && sensor && left > 0);
  const [forgot, setForgot] = useState(false);
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = 'name' in account ? account.name.split(' ')[0] : '';
  const demo = account.status === 'demo';

  // Ask for the finger straight away, once.
  const asked = useRef(false);
  useEffect(() => {
    if (!withFinger || asked.current) return;
    asked.current = true;
    openWithFingerprint();
  }, [withFinger, openWithFingerprint]);

  const tryIt = async (pin: string) => {
    setProblem(null);
    if (await openWithPin(pin).catch(() => false)) return;
    const now = left - 1;
    setProblem(now > 0 ? `Wrong PIN. ${now} ${now === 1 ? 'try' : 'tries'} left.` : null);
  };

  const usePassword = async () => {
    setBusy(true);
    setProblem(null);
    const r = await account.checkPassword(password);
    if (r.ok) await forgetPin();
    else setProblem(r.message);
    setBusy(false);
  };

  if (forgot || left === 0) {
    return (
      <Page>
        <Text accessibilityRole="header" className="font-display text-title text-ink">
          {left === 0 ? 'Too many wrong tries' : 'Forgot your PIN?'}
        </Text>
        {demo ? (
          <Text className="font-body text-body text-ink-muted">This is the demo shop. Leave it and open it again to start with no PIN.</Text>
        ) : (
          <>
            <Text className="font-body text-body text-ink-muted">Type the password you sign in with. Then you can choose a new PIN. You need data or Wi-Fi for this.</Text>
            {problem ? <StatusCard tone="red" title={problem} /> : null}
            <PasswordField label="Your password" value={password} onChangeText={setPassword} autoComplete="current-password" />
            <Button label={busy ? 'Checking…' : 'Open Ṣówóná'} loading={busy} disabled={!password || busy} onPress={usePassword} />
          </>
        )}
        {left > 0 ? <Button label="Back to my PIN" variant="link" onPress={() => { setProblem(null); setForgot(false); }} /> : null}
        <Button label={demo ? 'Leave the demo' : 'Sign out'} variant="link" onPress={account.signOut} />
      </Page>
    );
  }

  return (
    <Page>
      <Text accessibilityRole="header" className="text-center font-display text-title text-ink">
        {name ? `Hi ${name}` : 'Ṣówóná is locked'}
      </Text>
      {problem ? <StatusCard tone="red" title={problem} /> : <Text className="text-center font-body text-body text-ink-muted">Type your PIN to open the shop.</Text>}
      <PinPad onPin={tryIt} />
      {withFinger ? (
        <Button
          label={sensor === 'face' ? 'Use my face' : 'Use my fingerprint'}
          icon={sensor === 'face' ? 'face' : 'fingerprint'}
          variant="secondary"
          onPress={() => openWithFingerprint()}
        />
      ) : null}
      <Button label="Forgot your PIN?" variant="link" onPress={() => { setProblem(null); setForgot(true); }} />
    </Page>
  );
}

/** Once, after signing in. "Not now" is remembered. */
function Offer({ onDone }: { onDone: () => void }) {
  const { noPin, saved } = useLock();
  const [choosing, setChoosing] = useState(false);
  const skip = () => noPin().then(onDone, onDone);

  if (choosing) {
    return (
      <Page>
        <PinSetup onDone={onDone} />
        {saved?.kind === 'pin' ? null : <Button label="Not now" variant="link" onPress={skip} />}
      </Page>
    );
  }
  return (
    <Page>
      <View className="h-16 w-16 items-center justify-center self-center rounded-full bg-green-tint">
        <Icon name="lock" size={30} color={colors.green.ink} />
      </View>
      <Text accessibilityRole="header" className="text-center font-display text-title text-ink">
        Lock the app with a PIN?
      </Text>
      <Text className="text-center font-body text-body text-ink-muted">
        Anyone holding this phone can open your shop. A 4-number PIN stops them. You can change your mind later under PIN and fingerprint.
      </Text>
      <Button label="Choose a PIN" onPress={() => setChoosing(true)} />
      <Button label="Not now" variant="link" onPress={skip} />
    </Page>
  );
}
