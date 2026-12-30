/**
 * Staff join on their own phone: the code from the owner, their name, a phone number or email, and a password.
 * A phone number needs no text or email: the owner's code is the proof. Joining again with a new code is also how
 * they choose a new password. An email that already has an account signs in with its password and joins with it.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ChipGroup, PasswordField, ScreenHeader, StatusCard, TextField } from '@/components/ui';
import { formatPhone, loginFor, looksLikeEmail, normalisePhone, passwordProblem } from '@/domain';
import { useAccount } from '@/lib/account';

const WITH = [
  { value: 'phone', label: 'Phone number' },
  { value: 'email', label: 'Email' },
] as const;

export default function JoinScreen() {
  const { joinShop } = useAccount();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [joinWith, setJoinWith] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emailOk = looksLikeEmail(email);
  const goodPhone = normalisePhone(phone);
  const login = joinWith === 'phone' ? (goodPhone ?? '') : email;
  const problem8 = passwordProblem(password);
  const sameAgain = again.length < password.length || again === password;
  const ready = code.trim().length === 8 && name.trim() && loginFor(login) !== null && !problem8 && again === password;

  const go = async () => {
    setBusy(true);
    setProblem(null);
    const r = await joinShop({ code, name, login, password });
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
        <View className="gap-2">
          <Text className="font-label text-label text-ink">Sign in with</Text>
          <ChipGroup label="Sign in with" options={WITH} value={joinWith} onChange={setJoinWith} />
        </View>
        {joinWith === 'phone' ? (
          <TextField
            label="Your phone number"
            helper={
              goodPhone ? `You will sign in with ${formatPhone(goodPhone)}. Check it is right.` : 'You sign in with this. We won’t send you a text.'
            }
            error={phone.replace(/[^0-9]/g, '').length >= 11 && !goodPhone ? 'Check the number. It has 11 numbers, like 0803 555 1212.' : undefined}
            value={phone}
            onChangeText={setPhone}
            placeholder="0803 555 1212"
            keyboardType="phone-pad"
            inputMode="tel"
            autoComplete="tel"
          />
        ) : (
          <TextField
            label="Your email address"
            helper="You sign in with this. We email you a code to check it is yours."
            error={email.trim().length > 5 && !emailOk ? 'That email address looks wrong.' : undefined}
            value={email}
            onChangeText={setEmail}
            placeholder="you@gmail.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
          />
        )}
        <PasswordField
          label="Choose a password"
          helper={
            joinWith === 'phone'
              ? 'At least 8 letters or numbers. Forgot your old one? Choose a new one here.'
              : 'At least 8 letters or numbers. Already have a Ṣówóná account? Use that email and password.'
          }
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
        <Button label={busy ? 'Joining…' : 'Join the shop'} icon="arrow-right" loading={busy} disabled={!ready || busy} onPress={go} />
      </View>
    </SafeAreaView>
  );
}
