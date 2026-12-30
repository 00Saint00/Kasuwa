/**
 * Owner makes a join code so a member of staff can use the shop on their own phone. The code works once and
 * runs out after 7 days; making a new one cancels the old. Needs data, and a real account (not the demo).
 */
import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { formatPhone } from '@/domain';
import { useAccount } from '@/lib/account';
import { supabase } from '@/lib/supabase';

export function JoinCodeCard({ personId, firstName }: { personId: string; firstName: string }) {
  const account = useAccount();
  const [code, setCode] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** How they get in now. Undefined until we know (no data, for example): then nothing is said. */
  const [joined, setJoined] = useState<{ phone: string | null } | null | undefined>(undefined);

  const mine = account.status === 'signed-in' && account.membership.role === 'owner' ? account.membership : null;
  const shopToAsk = mine?.shopId;
  useEffect(() => {
    if (!shopToAsk) return;
    let stopped = false;
    supabase.rpc('staff_logins', { target: shopToAsk }).then(
      ({ data, error }) => {
        if (stopped || error) return;
        setJoined((data as { person_id: string; phone: string | null }[]).find((r) => r.person_id === personId) ?? null);
      },
      () => {},
    );
    return () => {
      stopped = true;
    };
  }, [shopToAsk, personId]);

  if (!mine) return null;
  const { shopId, shopName } = mine;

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
      {joined ? (
        <Text className="font-body-semibold text-body text-ink">
          {joined.phone ? `Signs in with ${formatPhone(joined.phone)}` : 'Signs in with an email'}
        </Text>
      ) : null}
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
          {joined
            ? `Forgot their password, or changed phone number? Give ${firstName} a new code to join again. The old sign-in then stops working.`
            : `Give ${firstName} a code so they can sign in on their own phone, with a phone number or an email.`}
        </Text>
      )}
      {problem ? <Text className="font-body text-small text-red">{problem}</Text> : null}
      <Button label={busy ? 'Making a code…' : code ? 'Make a new code' : 'Make a join code'} variant={code ? 'link' : 'secondary'} loading={busy} disabled={busy} onPress={make} />
    </Card>
  );
}
