/**
 * "Type the code we emailed you": proves the email is really theirs. Then the app finishes what they started
 * (making the shop, joining one, or signing in) and opens by itself.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ScreenHeader, StatusCard, TextField } from '@/components/ui';
import { useAccount } from '@/lib/account';

/** Seconds before "Send the code again" works, so people don't hit Supabase's limit. */
const WAIT = 60;

export default function CheckEmailScreen() {
  const { codeSentTo, checkEmailCode, sendCodeAgain } = useAccount();
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(WAIT);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!codeSentTo) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Check your email" back />
        <StatusCard tone="grey" icon="info" title="Start again" message="Sign up or sign in first, and we will email you a code." className="mt-4" />
        <Button label="Back to the start" variant="secondary" onPress={() => router.replace('/')} />
      </SafeAreaView>
    );
  }

  // Supabase codes are 6 to 8 numbers, depending on the project's setting.
  const ready = /^\d{6,8}$/.test(code);

  const go = async () => {
    setBusy(true);
    setProblem(null);
    const r = await checkEmailCode(code);
    setBusy(false);
    // On success the app opens the shop by itself.
    if (!r.ok) setProblem(r.message);
  };

  const again = async () => {
    setProblem(null);
    setNote(null);
    const r = await sendCodeAgain();
    if (r.ok) {
      setNote('A new code is on its way. Use the newest one.');
      setWait(WAIT);
    } else setProblem(r.message);
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Check your email" back />
        <Text className="font-body text-body text-ink">
          We sent a code to <Text className="font-body-semibold">{codeSentTo}</Text>. Type it here.
        </Text>
        <Text className="font-body text-small text-ink-muted">Can’t see it? Look in Spam or Promotions. It can take a minute.</Text>
        {problem ? <StatusCard tone="red" title={problem} /> : null}
        {note ? <StatusCard tone="green" title={note} /> : null}

        <TextField
          label="Code from the email"
          size="lg"
          value={code}
          onChangeText={(t) => setCode(t.replace(/[^0-9]/g, ''))}
          placeholder="6 numbers"
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={8}
          onSubmitEditing={() => ready && go()}
        />
        <Button
          label={wait > 0 ? `Send the code again (${wait})` : 'Send the code again'}
          variant="link"
          disabled={wait > 0}
          onPress={again}
        />
      </ScrollView>

      <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={busy ? 'Checking…' : 'Confirm'} icon="check-circle" loading={busy} disabled={!ready || busy} onPress={go} />
      </View>
    </SafeAreaView>
  );
}
