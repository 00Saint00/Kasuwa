/**
 * Screens 26 and 26b — More: who is using the phone, then the places that don't need a tab of their own.
 * Add staff shows in owner-only mode too: adding the first person is how staff mode switches on.
 */
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DemoLink } from '@/components/navigation/PlaceholderScreen';
import { Button, Card, MenuGroup, MenuRow, StatusCard } from '@/components/ui';
import { countsToReview, whoOwes } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { useAccount } from '@/lib/account';
import { useLock } from '@/lib/lock';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { periodStart, relativeDay } from '@/lib/time';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function MoreScreen() {
  const { data, stockCheckDraft } = useShop();
  const { staffMode, setStaffMode, setRole, demo } = useSession();
  const { signOut } = useAccount();
  const { saved } = useLock();
  const now = useNow();

  const monthStart = periodStart('month', now);
  const expenses = data.expenses.filter((e) => e.at >= monthStart).reduce((t, e) => t + e.amount, 0);
  const owed = whoOwes(data).total;
  const lastCheck = data.stockChecks.at(-1);
  const toReview = countsToReview(data).length;
  const stockCheck = toReview
    ? `${toReview} to check`
    : stockCheckDraft
    ? `${Object.keys(stockCheckDraft.counts).length} of ${stockCheckDraft.itemIds.length} counted`
    : lastCheck
      ? `Last: ${relativeDay(lastCheck.at, now)}`
      : 'Not done yet';
  const initials = data.shop.ownerName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <Text accessibilityRole="header" className="font-display text-title text-ink">
          More
        </Text>

        <View className="flex-row items-center gap-3 rounded-card border border-paper-line bg-paper-card px-card py-3">
          <View className="h-11 w-11 items-center justify-center rounded-full bg-green">
            <Text className="font-label text-label text-white">{initials}</Text>
          </View>
          <View className="flex-1">
            <Text className="font-label text-label text-ink">{data.shop.ownerName}</Text>
            <Text className="font-body text-small text-ink-muted">Owner · {data.shop.name}</Text>
          </View>
          {demo ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Switch to the salesperson view"
              onPress={() => setRole('salesperson')}
              className="min-h-tap justify-center rounded-sm px-2 active:bg-paper-sunk">
              <Text className="font-label text-label text-green">Switch</Text>
            </Pressable>
          ) : null}
        </View>

        <MenuGroup>
          <MenuRow first icon="receipt" label="Shop expenses" value={formatKobo(expenses)} onPress={() => router.push('/expenses')} />
          <MenuRow icon="staff" label="Who owes you" value={owed ? formatKobo(owed) : 'Nobody'} onPress={() => router.push('/customers')} />
          <MenuRow icon="clipboard" label="Stock check" value={stockCheck} onPress={() => router.push(toReview ? '/stock-check/review' : stockCheckDraft ? '/stock-check' : '/stock-check/choose')} />
          <MenuRow icon="chart" label="Monthly summary" value={SHORT_MONTHS[now.getMonth()]} onPress={() => router.push('/monthly-summary')} />
        </MenuGroup>

        <MenuGroup>
          <MenuRow first icon="settings" label="Shop settings" onPress={() => router.push('/shop-settings')} />
          <MenuRow icon="user-plus" label="Add staff" onPress={() => router.push('/edit-staff')} />
          <MenuRow icon="lock" label="PIN and fingerprint" value={saved?.kind === 'pin' ? 'On' : 'Off'} onPress={() => router.push('/pin-lock')} />
          <MenuRow icon="info" label="Help" onPress={() => router.push('/help')} />
        </MenuGroup>

        {demo ? (
          <Card title="Demo shop">
            <StatusCard
              tone="grey"
              icon="info"
              title="This is a sample shop"
              message="Try anything: your changes stay on this phone. Start your own shop when you are ready."
            />
            <Button
              label={staffMode ? 'Turn staff mode off (4 tabs)' : 'Turn staff mode on (5 tabs)'}
              variant="secondary"
              onPress={() => setStaffMode(!staffMode)}
            />
            <DemoLink />
            <Button label="Leave the demo" variant="secondary" icon="arrow-left" onPress={signOut} />
          </Card>
        ) : (
          <View>
            <Button label="Sign out" variant="link" icon="arrow-left" onPress={signOut} />
            <Button label="Delete my account" variant="link" onPress={() => router.push('/delete-account')} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
