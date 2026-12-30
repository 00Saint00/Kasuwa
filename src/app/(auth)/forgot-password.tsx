/**
 * Forgot password: type your email, get a code, type the code and a new password. Then you are signed in.
 */
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PasswordField, ScreenHeader, StatusCard, TextField } from '@/components/ui';
import { looksLikeEmail, passwordProblem } from '@/domain';
import { useAccount } from '@/lib/account';

export default function ForgotPasswordScreen() {
  const { resetSentTo, sendResetCode, resetPassword } = useAccount();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    setProblem(null);
    const r = await sendResetCode(email);
    setBusy(false);
    if (!r.ok) setProblem(r.message);
  };

  const weak = password ? passwordProblem(password) : null;
  const mismatch = again.length > 0 && again !== password;
  const ready = /^\d{6,8}$/.test(code) && password.length > 0 && !weak && again === password;

  const save = async () => {
    setBusy(true);
    setProblem(null);
    const r = await resetPassword({ code, password });
    setBusy(false);
    // On success the app opens the shop by itself.
    if (!r.ok) setProblem(r.message);
  };

  if (!resetSentTo) {
    return (
      <SafeAreaView className="flex-1 bg-paper">
        <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
          <ScreenHeader title="Forgot your password?" back />
          <Text className="font-body text-body text-ink">Type the email you signed up with. We will email you a code to choose a new password.</Text>
          <StatusCard
            tone="grey"
            icon="phone"
            title="Sign in with a phone number?"
            message="Ask the shop owner for a new code. Then go back to the start, tap “Work in a shop? Join with a code” and choose a new password."
          />
          {problem ? <StatusCard tone="red" title={problem} /> : null}
          <TextField
            label="Your email address"
            value={email}
            onChangeText={setEmail}
            placeholder="you@gmail.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            onSubmitEditing={() => looksLikeEmail(email) && send()}
          />
        </ScrollView>
        <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
          <Button label={busy ? 'Sending…' : 'Email me a code'} icon="arrow-right" loading={busy} disabled={!looksLikeEmail(email) || busy} onPress={send} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Choose a new password" back />
        <Text className="font-body text-body text-ink">
          If <Text className="font-body-semibold">{resetSentTo}</Text> has a Ṣówóná account, a code is on its way. Look in Spam too.
        </Text>
        {problem ? <StatusCard tone="red" title={problem} /> : null}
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
        />
        <PasswordField label="New password" value={password} onChangeText={setPassword} autoComplete="new-password" error={weak ?? undefined} />
        <PasswordField
          label="Type the new password again"
          value={again}
          onChangeText={setAgain}
          autoComplete="new-password"
          error={mismatch ? 'The two passwords are different.' : undefined}
        />
        <Button label="Send the code again" variant="link" onPress={send} />
      </ScrollView>
      <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={busy ? 'Saving…' : 'Save new password'} icon="check-circle" loading={busy} disabled={!ready || busy} onPress={save} />
      </View>
    </SafeAreaView>
  );
}
