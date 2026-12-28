/**
 * Staff join on their own phone: the code from the owner, their name, email and a password.
 * If the email already has an account, the password signs them in and they join with it.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, PasswordField, ScreenHeader, StatusCard, TextField } from '@/components/ui';
import { looksLikeEmail, passwordProblem } from '@/domain';
import { useAccount } from '@/lib/account';

export default function JoinScreen() {
  const { joinShop } = useAccount();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emailOk = looksLikeEmail(email);
  const problem8 = passwordProblem(password);
  const sameAgain = again.length < password.length || again === password;
  const ready = code.trim().length === 8 && name.trim() && emailOk && !problem8 && again === password;

  const go = async () => {
    setBusy(true);
    setProblem(null);
    const r = await joinShop({ code, name, email, password });
    setBusy(false);
    if (!r.ok) setProblem(r.message);
    else if (r.needsCode) router.push('/check-email');
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Join your shop" back />
        <Text className="font-body text-body text-ink-muted">
          Ask the shop owner for your code. They make it under Staff: your name, then Edit.
        </Text>
        {problem ? <StatusCard tone="red" title={problem} /> : null}

        <TextField
          label="Code from the owner"
          value={code}
          onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          placeholder="8 letters and numbers"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
        />
        <TextField label="Your name" value={name} onChangeText={setName} placeholder="For example: Amaka Okafor" autoCapitalize="words" autoComplete="name" />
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
          helper="At least 8 letters or numbers. Already have a Ṣówóná account? Use that email and password."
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

      <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={busy ? 'Joining…' : 'Join the shop'} icon="arrow-right" disabled={!ready || busy} onPress={go} />
      </View>
    </SafeAreaView>
  );
}
