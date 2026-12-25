/** Sign in with email and password: owners, and staff who joined on their own phone. */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PasswordField, ScreenHeader, StatusCard, TextField } from '@/components/ui';
import { looksLikeEmail } from '@/domain';
import { useAccount } from '@/lib/account';

export default function SignInScreen() {
  const { signIn } = useAccount();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ready = looksLikeEmail(email) && password.length > 0;

  const go = async () => {
    setBusy(true);
    setProblem(null);
    const r = await signIn({ email, password });
    setBusy(false);
    if (!r.ok) {
      setProblem(r.message);
      setPassword('');
    } else if (r.needsCode) router.push('/check-email');
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Sign in" back />
        {problem ? <StatusCard tone="red" title={problem} /> : null}

        <TextField
          label="Email address"
          value={email}
          onChangeText={setEmail}
          placeholder="you@gmail.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
        />
        <PasswordField
          label="Password"
          value={password}
          onChangeText={setPassword}
          autoComplete="current-password"
          onSubmitEditing={() => ready && go()}
        />
        <Button label="Forgot your password?" variant="link" onPress={() => router.push('/forgot-password')} />
      </ScrollView>

      <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={busy ? 'Signing in…' : 'Sign in'} icon="arrow-right" disabled={!ready || busy} onPress={go} />
      </View>
    </SafeAreaView>
  );
}
