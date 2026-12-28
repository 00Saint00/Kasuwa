/**
 * Counts to check (owner): every staff count waiting for her, one card per item. Each card shows what the records
 * said when each person counted and what they counted, so sales in between never cause a false alarm.
 * If the counts all match, one tap. If they agree something is missing, she picks what happened and accepts.
 * If they disagree, she picks whose count to use, asks for a recount, or ignores it.
 * Accepting moves stock by the difference, so sales since the count stay counted.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, ChipGroup, EmptyState, Icon, NairaText, ScreenHeader, StatusCard, useToast } from '@/components/ui';
import { DIFFERENCE_REASON_LABELS } from '@/data/labels';
import { countsToReview, itemTitle, personName, type CountToReview } from '@/data/selectors';
import { useShop } from '@/data/store';
import type { ShopData } from '@/data/types';
import { countDifference, piecesAfterAccepting, type DifferenceReason } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { formatTime } from '@/lib/time';
import { colors } from '@/theme';

const fewerOrMore = (d: number) => (d === 0 ? 'matches' : d < 0 ? `${-d} fewer` : `${d} more`);

export default function ReviewCountsScreen() {
  const { data, decideCounts } = useShop();
  const { managesStock, personId } = useSession();
  const toast = useToast();

  if (!managesStock) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Counts to check" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner and managers can see this" />
      </SafeAreaView>
    );
  }

  const list = countsToReview(data);
  const matching = list.filter((x) => x.review.kind === 'matches');
  const problems = list.length - matching.length;

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Counts to check" back />

        {list.length === 0 ? (
          <EmptyState icon="stock" title="Nothing to check" message="When your staff count stock, their counts wait here for you." />
        ) : (
          <>
            <Text className="font-body text-body text-ink-muted">
              Your stock only changes when you accept. Each count is compared with what your records said at the moment it
              was counted.
            </Text>
            {problems ? (
              <StatusCard
                tone="amber"
                title={`${problems} ${problems === 1 ? 'item needs' : 'items need'} a look`}
                message={matching.length ? `${matching.length} more matched your records.` : undefined}
              />
            ) : null}
            {matching.length > 1 ? (
              <Button
                label={`Accept all ${matching.length} that match`}
                variant="secondary"
                icon="check-circle"
                onPress={() => {
                  matching.forEach((m) => decideCounts({ itemId: m.item.id, decision: 'accept', byId: personId }));
                  toast.show(`${matching.length} counts accepted. Nothing changed.`);
                }}
              />
            ) : null}
          </>
        )}

        {list.map((entry) => (
          <ReviewCard key={entry.item.id} data={data} entry={entry} byId={personId} />
        ))}

        {list.length === 0 ? <Button label="Back" variant="secondary" onPress={() => router.back()} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ReviewCard({ data, entry, byId }: { data: ShopData; entry: CountToReview; byId: string }) {
  const { decideCounts } = useShop();
  // Without the money switch a manager's phone doesn't have everyone's sales either.
  const { seesMoney } = useSession();
  const toast = useToast();
  const { item, counts, review } = entry;
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [reason, setReason] = useState<DifferenceReason | null>(null);

  const chosen =
    review.kind === 'disagree' ? counts.find((c) => c.id === chosenId) : counts.at(-1);
  const difference = chosen ? countDifference(chosen) : null;
  const needsReason = difference !== null && difference !== 0;
  const canAccept = chosen !== undefined && (!needsReason || reason !== null);
  const title = itemTitle(data, item);

  const header = {
    matches: { tone: 'green', text: counts.length > 1 ? `All ${counts.length} counts agree · matches your records` : 'Matches your records' },
    missing: {
      tone: 'red',
      text: `${counts.length > 1 ? `${counts.length === 2 ? 'Both' : `All ${counts.length}`} agree: ` : ''}${-review.difference!} missing${seesMoney ? ` · ${formatKobo(-review.difference! * item.avgCost)}` : ''}`,
    },
    extra: { tone: 'amber', text: `${counts.length > 1 ? 'They agree: ' : ''}${review.difference} more than your records` },
    disagree: { tone: 'amber', text: "The counts don't agree" },
  } as const;
  const h = header[review.kind];

  const decide = (decision: 'accept' | 'ignore' | 'recount') => {
    decideCounts({ itemId: item.id, decision, countId: chosen?.id, reason: reason ?? undefined, byId });
    toast.show(
      decision === 'recount'
        ? `Your staff will be asked to count ${title} again`
        : decision === 'ignore'
          ? `${title}: records kept as they are`
          : difference
            ? `${title}: stock is now ${piecesAfterAccepting(item.pieces, chosen!)}`
            : `${title}: accepted`,
    );
  };

  return (
    <Card>
      <Text accessibilityRole="header" className="font-label text-label text-ink">
        {title}
      </Text>
      <StatusCard tone={h.tone} title={h.text} />

      {counts.map((c) => {
        const d = countDifference(c);
        const pickable = review.kind === 'disagree';
        const picked = chosenId === c.id;
        const body = (
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-baseline justify-between gap-2">
              <Text className="font-body-semibold text-body text-ink">
                {personName(data, c.byId)} · {formatTime(c.at)}
              </Text>
              <Text className={`font-label text-small ${d < 0 ? 'text-red' : d > 0 ? 'text-amber-ink' : 'text-green-ink'}`}>{fewerOrMore(d)}</Text>
            </View>
            <Text className="font-body text-small text-ink-muted">
              Counted {c.counted} · your records said {c.recorded} then
            </Text>
            {c.changes?.length ? (
              <Text className="font-body text-small text-ink-muted">
                Changed {[...c.changes.map((x) => x.counted), c.counted].join(' → ')} (last at {formatTime(c.at)})
              </Text>
            ) : null}
          </View>
        );
        return pickable ? (
          <Pressable
            key={c.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: picked }}
            accessibilityLabel={`Use ${personName(data, c.byId)}'s count, ${c.counted}, ${fewerOrMore(d)}`}
            onPress={() => setChosenId(c.id)}
            className={`min-h-tap flex-row items-start gap-3 rounded-sm border p-2 ${picked ? 'border-2 border-green bg-green-tint' : 'border-paper-line'}`}>
            <Icon name={picked ? 'check-circle' : 'minus-circle'} size={20} color={picked ? colors.green.ink : colors.ink.muted} />
            {body}
          </Pressable>
        ) : (
          <View key={c.id} className="flex-row gap-3 border-t border-paper-line pt-2">
            {body}
          </View>
        );
      })}

      {review.kind === 'disagree' && !chosen ? (
        <Text className="font-body text-small text-ink-muted">Tap a count to use it, or ask for a recount.</Text>
      ) : null}

      {seesMoney && entry.soldSinceFirst ? (
        <Text className="font-body text-small text-ink-muted">
          {entry.soldSinceFirst} sold since the first count. Your records say {item.pieces} now
          {difference ? `, ${piecesAfterAccepting(item.pieces, chosen!)} if you accept` : ''}.
        </Text>
      ) : difference ? (
        <Text className="font-body text-small text-ink-muted">
          Your records say {item.pieces} now, {piecesAfterAccepting(item.pieces, chosen!)} if you accept.
        </Text>
      ) : null}
      {seesMoney && entry.soldAround && review.kind !== 'matches' ? (
        <StatusCard
          tone="amber"
          title={`${entry.soldAround} sold around the time of counting`}
          message="A sale rung up a few minutes late can make a count look wrong. Check before you accept."
        />
      ) : null}

      {needsReason ? (
        <>
          <Text className="font-label text-label text-ink">What happened? (to accept)</Text>
          <ChipGroup label={`What happened to ${title}?`} options={DIFFERENCE_REASON_LABELS} value={reason} onChange={setReason} />
          {seesMoney && difference! < 0 ? (
            <View className="flex-row items-center justify-between">
              <Text className="font-body text-small text-ink-muted">Comes off your profit as stock missing</Text>
              <NairaText amount={-difference! * item.avgCost} size="label" tone="red" />
            </View>
          ) : null}
        </>
      ) : null}

      {review.kind === 'matches' ? (
        <Button label="All correct" icon="check-circle" onPress={() => decide('accept')} />
      ) : (
        <>
          <Button label="Accept" icon="check-circle" disabled={!canAccept} onPress={() => decide('accept')} />
          <View className="flex-row gap-2">
            <Button label="Count again" variant="secondary" fullWidth={false} className="flex-1" onPress={() => decide('recount')} />
            <Button label="Ignore" variant="secondary" fullWidth={false} className="flex-1" onPress={() => decide('ignore')} />
          </View>
          <Text className="font-body text-small text-ink-muted">Ignore keeps your records as they are. The difference stays in the history.</Text>
        </>
      )}
    </Card>
  );
}
