/**
 * Owner makes a join code so a member of staff can use the shop on their own phone. The code works once and
 * runs out after 7 days; making a new one cancels the old. Needs data, and a real account (not the demo).
 */
import { useState } from 'react';
import { Share, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { useAccount } from '@/lib/account';
import { supabase } from '@/lib/supabase';

export function JoinCodeCard({ personId, firstName }: { personId: string; firstName: string }) {
  const account = useAccount();
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (account.status !== 'signed-in' || account.membership.role !== 'owner') return null;
  const { shopId, shopName } = account.membership;

  const make = async () => {
    setBusy(true);
    setProblem(null);
    const { data, error } = await supabase.rpc('create_invite', { target_shop: shopId, staff_person_id: personId });
    setBusy(false);
    if (error) setProblem(error.message.toLowerCase().includes('fetch') ? 'Needs data or Wi-Fi to make a code.' : 'Couldn\u2019t make a code. Try again.');
    else setCode(data as string);
  };

  return (
    <Card title={`${firstName}\u2019s own phone`}>
      {code ? (
        <View className="gap-2">
          <Text className="font-body text-body text-ink">
            On their phone: open Ṣówóná, tap “Work in a shop? Join with a code”, and type this code.
          </Text>
          <Text selectable accessibilityLabel={`Code: ${code.split('').join(' ')}`} className="text-center font-display text-display tracking-widest text-ink">
            {code}
          </Text>
          <Text className="font-body text-small text-ink-muted">Works once, for 7 days.</Text>
          <Button
            label="Send the code"
            variant="secondary"
            icon="share"
            onPress={() => Share.share({ message: `Join ${shopName} on Ṣówóná. Open the app, tap "Work in a shop? Join with a code" and type this code: ${code}` }).catch(() => {})}
          />
        </View>
      ) : (
        <Text className="font-body text-body text-ink-muted">
          Give {firstName} a code so they can sign in on their own phone. If they joined before with another email, the new one takes over.
        </Text>
      )}
      {problem ? <Text className="font-body text-small text-red">{problem}</Text> : null}
      <Button label={busy ? 'Making a code…' : code ? 'Make a new code' : 'Make a join code'} variant={code ? 'link' : 'secondary'} disabled={busy} onPress={make} />
    </Card>
  );
}
