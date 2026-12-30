/**
 * Delete my account. Says plainly what happens for this person, asks for the password again, and (owners) the
 * shop name. Salesperson: the login goes now, their work stays with the shop. Owner: the shop closes now and is
 * wiped after 7 days unless they sign back in and keep it.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, PasswordField, ScreenHeader, StatusCard, TextField } from '@/components/ui';
import { useAccount } from '@/lib/account';

export default function DeleteAccountScreen() {
  const account = useAccount();
  const [password, setPassword] = useState('');
  const [shopName, setShopName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (account.status !== 'signed-in' && account.status !== 'no-shop') {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Delete my account" back />
        <StatusCard tone="grey" icon="info" title="Sign in first" message="The demo shop has no account to delete." className="mt-4" />
      </SafeAreaView>
    );
  }

  const membership = account.status === 'signed-in' ? account.membership : null;
  const isOwner = membership?.role === 'owner';
  const ready = password.length > 0 && (!isOwner || shopName.trim().length > 0);

  const go = async () => {
    setBusy(true);
    setProblem(null);
    const r = await account.deleteAccount({ password, shopName: isOwner ? shopName : undefined });
    setBusy(false);
    if (!r.ok) {
      setProblem(r.message);
      setPassword('');
    }
    // On success the app moves on by itself: to the welcome screen, or (owners) to "Your shop is closed".
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Delete my account" back />

        {isOwner ? (
          <Card title="What happens">
            <Text className="font-body text-body text-ink">
              <Text className="font-body-semibold">{membership.shopName}</Text> closes straight away. You and your staff can’t get in.
            </Text>
            <Text className="font-body text-body text-ink">
              After 7 days, the shop and everything in it is deleted for good: sales, stock, customers who owe, expenses, end of days and your staff list.
            </Text>
            <Text className="font-body text-body text-ink">Changed your mind? Sign in within 7 days and tap Keep my shop.</Text>
            <Text className="font-body text-small text-ink-muted">Your staff keep their own logins, but they won’t have a shop any more.</Text>
          </Card>
        ) : (
          <Card title="What happens">
            <Text className="font-body text-body text-ink">Your login is deleted straight away. You won’t be able to sign in with it again.</Text>
            <Text className="font-body text-body text-ink">
              The sales, end of days and counts you recorded stay with {membership ? membership.shopName : 'the shop'}. They are the shop’s records.
            </Text>
            <Text className="font-body text-small text-ink-muted">
              Coming back later? Make a new account and ask the owner for a new code. Your old sales will be there.
            </Text>
          </Card>
        )}

        {problem ? <StatusCard tone="red" title={problem} /> : null}

        {isOwner ? (
          <TextField
            label="Type your shop name to confirm"
            helper={`Type: ${membership.shopName}`}
            value={shopName}
            onChangeText={setShopName}
            autoCapitalize="words"
            autoCorrect={false}
          />
        ) : null}
        <PasswordField label="Your password" value={password} onChangeText={setPassword} autoComplete="current-password" />
      </ScrollView>

      <View className="gap-2 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button
          label={busy ? 'Deleting…' : isOwner ? 'Close my shop and delete my account' : 'Delete my account'}
          variant="danger"
          loading={busy}
          disabled={!ready || busy}
          onPress={go}
        />
        <Button label="Keep my account" variant="link" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}
