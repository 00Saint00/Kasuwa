/**
 * Welcome: the first screen on a new phone. Owners start here ("I own a shop"); staff take the smaller
 * "Work in a shop?" link and join with the owner's code. Signed in but not in a shop yet (sign-up stopped half
 * way): finish here by naming the shop or typing a join code.
 */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, StatusCard, TextField } from '@/components/ui';
import { useAccount } from '@/lib/account';

const LOGO = require('../../../assets/images/logo-mark.png');

export default function WelcomeScreen() {
  const account = useAccount();
  if (account.status === 'no-shop') return <FinishSetup />;
  if (account.status === 'shop-closed') return <ShopClosed />;

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="flex-grow justify-between gap-8 px-gutter pb-6 pt-12">
        <View className="gap-3">
          <View className="flex-row items-center gap-3">
            {/* The name is right beside it, so screen readers skip the picture. */}
            <Image source={LOGO} style={{ width: 56, height: 56 }} accessible={false} alt="" />
            <Text accessibilityRole="header" className="font-display text-display text-green">
              Ṣówóná
            </Text>
          </View>
          <Text className="font-display text-title text-ink">Know what you sold, what is left, and where the money is.</Text>
          <Text className="font-body text-body text-ink-muted">
            Record sales in seconds, see your profit, and check your staff’s end of day. Works without data.
          </Text>
        </View>

        <View className="gap-3">
          <Button label="Create your shop account" icon="arrow-right" onPress={() => router.push('/sign-up')} />
          <Button label="Sign in" variant="secondary" onPress={() => router.push('/sign-in')} />
          <Button label="Work in a shop? Join with a code" variant="link" onPress={() => router.push('/join')} />
          <Button label="Look around a demo shop" variant="link" onPress={account.startDemo} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Signed in, but the shop wasn't made (or the code not entered). */
function FinishSetup() {
  const account = useAccount();
  const { finishShop, signOut } = account;
  const removedFrom = account.status === 'no-shop' ? account.removedFrom : undefined;
  const [shopName, setShopName] = useState('');
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<'shop' | 'join' | null>(null);

  const run = async (input: { shopName: string } | { code: string }) => {
    setBusy('code' in input ? 'join' : 'shop');
    setProblem(null);
    const r = await finishShop(input);
    setBusy(null);
    if (!r.ok) setProblem(r.message);
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-8" keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" className="font-display text-title text-ink">
          {removedFrom ? 'Your access is off' : 'Nearly there'}
        </Text>
        {removedFrom ? (
          <StatusCard
            tone="grey"
            icon="lock"
            title={`You can't get into ${removedFrom} any more`}
            message="The owner turned off your access. If that is a mistake, ask them to bring you back: the shop then opens again by itself."
          />
        ) : (
          <Text className="font-body text-body text-ink-muted">You are signed in, but not in a shop yet.</Text>
        )}
        {problem ? <StatusCard tone="red" title={problem} /> : null}

        <Card title="I own the shop">
          <TextField label="Shop name" value={shopName} onChangeText={setShopName} placeholder="For example: Ngozi Stores" autoCapitalize="words" />
          <Button label={busy === 'shop' ? 'Making your shop…' : 'Make my shop'} loading={busy === 'shop'} disabled={busy !== null || !shopName.trim()} onPress={() => run({ shopName })} />
        </Card>

        <Card title="I work in a shop">
          <TextField label="Code from the owner" value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="8 letters and numbers" autoCapitalize="characters" maxLength={8} />
          <Button label={busy === 'join' ? 'Joining…' : 'Join the shop'} loading={busy === 'join'} variant="secondary" disabled={busy !== null || code.trim().length < 8} onPress={() => run({ code })} />
        </Card>

        <Button label="Sign out" variant="link" onPress={signOut} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** The owner deleted their account. The owner can keep the shop for 7 days; staff are told to ask the owner. */
function ShopClosed() {
  const account = useAccount();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (account.status !== 'shop-closed') return null;
  const { membership, deleteAfter, keepShop, signOut } = account;
  const isOwner = membership.role === 'owner';
  const when = deleteAfter.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const keep = async () => {
    setBusy(true);
    setProblem(null);
    const r = await keepShop();
    setBusy(false);
    // On success the shop opens by itself and fills up again from Supabase.
    if (!r.ok) setProblem(r.message);
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-8">
        <Text accessibilityRole="header" className="font-display text-title text-ink">
          {membership.shopName} is closed
        </Text>
        {isOwner ? (
          <StatusCard
            tone="amber"
            title={`Everything will be deleted on ${when}`}
            message="You deleted your account, so nobody can get into the shop. Keep it, and it all comes back as it was."
          />
        ) : (
          <StatusCard
            tone="grey"
            icon="info"
            title="The owner has closed this shop"
            message="Ask them if you think this is a mistake. If they keep the shop, it opens again for you."
          />
        )}
        {problem ? <StatusCard tone="red" title={problem} /> : null}
      </ScrollView>
      <View className="gap-2 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        {isOwner ? <Button label={busy ? 'Opening…' : 'Keep my shop'} icon="check-circle" loading={busy} disabled={busy} onPress={keep} /> : null}
        <Button label="Sign out" variant={isOwner ? 'link' : 'secondary'} onPress={signOut} />
      </View>
    </SafeAreaView>
  );
}
