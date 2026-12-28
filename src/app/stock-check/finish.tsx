/**
 * Screen 14b — Count finished: the differences, valued at the buying price, each needing "What happened?".
 * Save and finish corrects the records to what was counted and keeps every difference with its reason.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, ChipGroup, EmptyState, NairaText, ScreenHeader, StatusCard, useToast } from '@/components/ui';
import { DIFFERENCE_REASON_LABELS } from '@/data/labels';
import { findItem, itemTitle } from '@/data/selectors';
import { useShop } from '@/data/store';
import { summariseStockCheck, type DifferenceReason } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';

export default function StockCheckFinishScreen() {
  const { data, stockCheckDraft: draft, finishStockCheck } = useShop();
  const { personId, seesMoney } = useSession();
  const toast = useToast();
  const [reasons, setReasons] = useState<Record<string, DifferenceReason>>({});

  if (!draft) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Count finished" back />
        <EmptyState icon="stock" title="No count in progress" message="Start a stock check from the Stock tab." />
      </SafeAreaView>
    );
  }

  const rows = draft.itemIds
    .map((id) => findItem(data, id))
    .filter((i) => i !== undefined)
    .map((i) => ({ itemId: i.id, recorded: draft.recorded[i.id] ?? i.pieces, counted: draft.counts[i.id] ?? null, unitCost: i.avgCost, reason: reasons[i.id] ?? null }));
  const summary = summariseStockCheck(rows);
  const diffs = summary.rows.filter((r) => r.kind === 'missing' || r.kind === 'extra');
  const matched = summary.rows.filter((r) => r.kind === 'matches').length;
  const notCounted = summary.total - summary.counted;
  const reasonsLeft = diffs.filter((d) => !reasons[d.itemId]).length;
  const single = draft.itemIds.length === 1;

  const save = () => {
    if (!summary.canFinish) return;
    finishStockCheck(personId, reasons);
    toast.show(diffs.length ? `Saved. ${diffs.length} ${diffs.length === 1 ? 'record' : 'records'} corrected.` : 'Saved. Everything matched.');
    // Back past the counting screen to wherever the check started (Stock tab or the product).
    router.dismiss(2);
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Count finished" back />

        {notCounted ? (
          <StatusCard
            tone="amber"
            title={`${notCounted} ${notCounted === 1 ? 'item' : 'items'} not counted yet`}
            message="Go back and count them, or save and finish later."
          />
        ) : null}

        {diffs.length ? (
          <Card>
            <Text className="font-body text-small text-ink-muted">Differences found</Text>
            <Text className="font-display text-title text-ink">
              {diffs.length} {diffs.length === 1 ? 'item' : 'items'}
              {seesMoney ? ` · ${formatKobo(summary.missingValue + summary.extraValue)}` : ''}
            </Text>
            <Text className="font-body text-small text-ink-muted">
              {seesMoney && summary.missingValue ? `${formatKobo(summary.missingValue)} missing at your buying price. ` : ''}
              {seesMoney && summary.extraValue ? `${formatKobo(summary.extraValue)} more than the records. ` : ''}
              Your stock records will be corrected to what you counted.
            </Text>
          </Card>
        ) : summary.counted ? (
          <StatusCard tone="green" title={single ? 'It matches your records' : 'Everything matched your records'} message="Nothing is missing." />
        ) : null}

        {diffs.map((d) => {
          const item = findItem(data, d.itemId)!;
          const row = rows.find((r) => r.itemId === d.itemId)!;
          const missing = d.kind === 'missing';
          return (
            <Card key={d.itemId} className={!reasons[d.itemId] ? 'border-2 border-amber' : ''}>
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1">
                  <Text className="font-label text-label text-ink">{itemTitle(data, item)}</Text>
                  <Text className="font-body text-small text-ink-muted">
                    Records {row.recorded} → counted {row.counted}
                  </Text>
                </View>
                {seesMoney ? <NairaText amount={d.value} size="label" tone={missing ? 'red' : 'ink'} /> : null}
              </View>
              <StatusCard
                tone={missing ? 'red' : 'amber'}
                title={missing ? `${-d.difference} missing` : `${d.difference} more than the records`}
              />
              <Text className="font-label text-label text-ink">What happened? (required)</Text>
              <ChipGroup
                label={`What happened to ${itemTitle(data, item)}?`}
                options={DIFFERENCE_REASON_LABELS}
                value={reasons[d.itemId] ?? null}
                onChange={(r) => setReasons((x) => ({ ...x, [d.itemId]: r }))}
              />
            </Card>
          );
        })}

        {matched && diffs.length ? (
          <Text className="font-body text-body text-ink-muted">
            {matched} {matched === 1 ? 'item' : 'items'} matched the records.
          </Text>
        ) : null}
      </ScrollView>

      <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label="Save and finish" icon="check-circle" disabled={!summary.canFinish} onPress={save} />
        <Text className="text-center font-body text-small text-ink-muted">
          {notCounted
            ? 'Count every item to finish.'
            : reasonsLeft
              ? `Choose what happened for ${reasonsLeft} more ${reasonsLeft === 1 ? 'item' : 'items'}.`
              : 'Every difference is saved with the reason you picked.'}
        </Text>
        {notCounted ? <Button label="Back to counting" variant="link" onPress={() => router.back()} /> : null}
      </View>
    </SafeAreaView>
  );
}
