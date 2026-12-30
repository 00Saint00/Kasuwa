/** Owner sign-up: shop name, your name, email and a password. Makes the account and the shop. */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PasswordField, ScreenHeader, StatusCard, TextField } from '@/components/ui';
import { looksLikeEmail, passwordProblem } from '@/domain';
import { useAccount } from '@/lib/account';

export default function SignUpScreen() {
  const { signUpOwner } = useAccount();
  const [shopName, setShopName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emailOk = looksLikeEmail(email);
  const problem8 = passwordProblem(password);
  const sameAgain = again.length < password.length || again === password;
  const ready = shopName.trim() && name.trim() && emailOk && !problem8 && again === password;

  const save = async () => {
    setBusy(true);
    setProblem(null);
    const r = await signUpOwner({ shopName, ownerName: name, email, password });
    setBusy(false);
    // On success the app opens the shop by itself, unless the emailed code comes first.
    if (!r.ok) setProblem(r.message);
    else if (r.needsCode) router.push('/check-email');
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Start your shop" back />
        {problem ? <StatusCard tone="red" title={problem} /> : null}

        <TextField label="Shop name" value={shopName} onChangeText={setShopName} placeholder="For example: Ngozi Stores" autoCapitalize="words" />
        <TextField label="Your name" value={name} onChangeText={setName} placeholder="For example: Ngozi Obiora" autoCapitalize="words" autoComplete="name" />
        <TextField
          label="Your email address"
          helper="You sign in with this."
          error={email.trim().length > 5 && !emailOk ? 'That email address looks wrong.' : undefined}
          value={email}
          onChangeText={setEmail}
          placeholder="you@gmail.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
        />
        <PasswordField
          label="Choose a password"
          helper="At least 8 letters or numbers. Remember it: you need it on a new phone."
          error={password.length >= 8 ? (problem8 ?? undefined) : undefined}
          value={password}
          onChangeText={setPassword}
          autoComplete="new-password"
        />
        <PasswordField
          label="Type the password again"
          error={sameAgain ? undefined : 'The two passwords are not the same.'}
          value={again}
          onChangeText={setAgain}
        />
      </ScrollView>

      <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={busy ? 'Making your shop…' : 'Make my shop'} icon="check-circle" loading={busy} disabled={!ready || busy} onPress={save} />
        <Text className="text-center font-body text-small text-ink-muted">Free while Ṣówóná is being tested.</Text>
      </View>
    </SafeAreaView>
  );
}
