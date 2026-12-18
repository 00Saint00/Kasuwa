/**
 * Notifications (owner). What staff did in the last 7 days, newest first: end of day sent, sales fixed or
 * cancelled, requests and stock counts. Things still waiting for the owner are at the top. Opening this screen
 * marks everything as seen, so the bell on Home stops counting it.
 */
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, Icon, type IconName, ScreenHeader, StatusCard } from '@/components/ui';
import { type FeedEntry, type FeedKind, ownerFeed, personName } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { useSession } from '@/lib/session';
import { daysAgo, formatTime, relativeDay } from '@/lib/time';
import { colors } from '@/theme';

const WORDS: Record<FeedKind, { icon: IconName; text: string }> = {
  handover: { icon: 'end-of-day', text: 'sent end of day' },
  'cancel-asked': { icon: 'minus-circle', text: 'asked you to cancel a sale' },
  'change-asked': { icon: 'edit', text: 'asked you to change a sale' },
  'sale-fixed': { icon: 'edit', text: 'fixed a sale' },
  'sale-cancelled': { icon: 'minus-circle', text: 'cancelled a sale' },
  count: { icon: 'clipboard', text: 'counted stock' },
};

const target = (e: FeedEntry): Href =>
  e.kind === 'handover'
    ? { pathname: '/handover/[id]', params: { id: e.targetId! } }
    : e.kind === 'count'
      ? '/stock-check/review'
      : { pathname: '/sale/[id]', params: { id: e.targetId! } };

export default function NotificationsScreen() {
  const { data, markAlertsSeen } = useShop();
  const { role } = useSession();
  const now = useNow();
  const seenBefore = data.alertsSeenAt;

  // Looking at the list counts as seeing it. Runs once when the screen opens.
  useEffect(() => {
    if (role === 'owner') markAlertsSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (role !== 'owner') {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Notifications" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner sees notifications" className="mt-4" />
      </SafeAreaView>
    );
  }

  const feed = ownerFeed(data, daysAgo(now, 7));
  const open = feed.filter((e) => e.open);
  const done = feed.filter((e) => !e.open);

  const row = (e: FeedEntry, i: number) => {
    const w = WORDS[e.kind];
    const isNew = !seenBefore || e.at > seenBefore;
    const who = personName(data, e.byId);
    return (
      <Pressable
        key={e.id}
        accessibilityRole="button"
        accessibilityLabel={`${isNew ? 'New. ' : ''}${who} ${w.text}. ${e.detail}. ${relativeDay(e.at, now)} ${formatTime(e.at)}`}
        onPress={() => router.push(target(e))}
        className={`min-h-tap flex-row items-start gap-3 px-card py-3 active:bg-paper-sunk ${i ? 'border-t border-paper-line' : ''}`}>
        <View className="h-9 w-9 items-center justify-center rounded-sm bg-paper-sunk">
          <Icon name={w.icon} size={20} color={e.open ? colors.amber.ink : colors.ink.muted} />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="font-body-semibold text-body text-ink">
            {who} {w.text}
          </Text>
          <Text className="font-body text-small text-ink-muted">
            {e.detail} · {relativeDay(e.at, now)} {formatTime(e.at)}
          </Text>
        </View>
        {isNew ? <View accessibilityElementsHidden className="mt-2 h-2.5 w-2.5 rounded-full bg-green" /> : null}
      </Pressable>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Notifications" back />
        {feed.length === 0 ? (
          <EmptyState icon="bell" title="Nothing new" message="When staff send end of day, fix a sale or count stock, it shows here." />
        ) : null}
        {open.length ? (
          <>
            <Text accessibilityRole="header" className="font-label text-label text-ink">
              Waiting for you ({open.length})
            </Text>
            <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">{open.map(row)}</View>
          </>
        ) : null}
        {done.length ? (
          <>
            <Text accessibilityRole="header" className="font-label text-label text-ink">
              Last 7 days
            </Text>
            <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">{done.map(row)}</View>
          </>
        ) : null}
        {feed.length ? (
          <Text className="font-body text-small text-ink-muted">
            Things waiting for you stay at the top until you deal with them. A green dot means new since you last looked.
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
