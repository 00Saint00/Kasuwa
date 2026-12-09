/**
 * Stock count for a salesperson: blind. They see the item and type what they count. They never see the records,
 * anyone else's count, or whether theirs matched. Each count is saved for the owner straight away; stock doesn't
 * change until she accepts it. They can change their own count until they send their end of day.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, EmptyState, Icon, ScreenHeader, SearchField, StatusCard, TextField, useToast } from '@/components/ui';
import { findItem, itemTitle, myCountsToday } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import type { Item } from '@/data/types';
import { describePieces } from '@/domain';
import { useSession } from '@/lib/session';
import { useStepBack } from '@/lib/stepBack';
import { colors } from '@/theme';

export default function StaffCountScreen() {
  const { data, staffCountLists, saveStaffCount, endStaffCount } = useShop();
  const { personId, role } = useSession();
  const now = useNow();
  const toast = useToast();
  const owner = data.shop.ownerName.split(' ')[0];

  const list = staffCountLists[personId];
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  // Back goes to the item before (showing your own number for it), and leaves only from the first one.
  const steps = useStepBack<string>((id) => {
    setCurrentId(id);
    const own = data.staffCounts
      .filter((c) => c.byId === personId && c.itemId === id && (!list || c.at >= list.startedAt))
      .sort((a, b) => b.at.getTime() - a.at.getTime())[0];
    setTyped(own ? String(own.counted) : '');
  });

  if (role !== 'salesperson' || !list) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Stock count" back />
        <EmptyState icon="stock" title="Nothing to count" message="Choose what to count first." />
        <Button label="Choose what to count" icon="list" onPress={() => router.replace('/stock-check/choose')} />
      </SafeAreaView>
    );
  }

  const items = list.itemIds.map((id) => findItem(data, id)).filter((i): i is Item => i !== undefined);
  const mine = myCountsToday(data, personId, now);
  // Their latest count of each item today (a count the owner already decided on also counts as done).
  const latest = new Map<string, (typeof mine)[number]>();
  // Only counts since this list started count as done; an earlier count today can still be changed from here.
  for (const m of mine) {
    if (m.count.at < list.startedAt) continue;
    if (!latest.get(m.count.itemId) || m.count.at > latest.get(m.count.itemId)!.count.at) latest.set(m.count.itemId, m);
  }
  const done = items.filter((i) => latest.has(i.id));

  const firstNotCounted = (after?: string) => {
    const start = after ? items.findIndex((i) => i.id === after) + 1 : 0;
    return [...items.slice(start), ...items.slice(0, start)].find((i) => !latest.has(i.id) && i.id !== after);
  };
  const current = items.find((i) => i.id === currentId) ?? firstNotCounted();
  const currentCount = current ? latest.get(current.id) : undefined;
  const locked = Boolean(currentCount?.locked);
  const number = typed === '' ? null : parseInt(typed, 10);

  const choose = (id: string) => {
    steps.remember(current?.id);
    setCurrentId(id);
    const m = latest.get(id);
    // Changing your own count starts from your own number, never from the records.
    setTyped(m ? String(m.count.counted) : '');
  };

  const save = () => {
    if (!current || number === null || locked) return;
    if (!saveStaffCount(personId, current.id, number)) {
      toast.show('This count is locked');
      return;
    }
    toast.show('Saved');
    steps.remember(current.id);
    const next = firstNotCounted(current.id);
    setTyped('');
    setCurrentId(next?.id ?? null);
  };

  const finish = () => {
    endStaffCount(personId);
    toast.show(`Your counts are saved. ${owner} will check them.`);
    if (router.canGoBack()) router.back();
    else router.replace('/today');
  };

  const q = query.trim().toLowerCase();
  const found = q ? items.filter((i) => itemTitle(data, i).toLowerCase().includes(q)) : [];

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Stock count" back={steps.back} />
        <Text className="font-label text-label text-ink">
          {done.length} of {items.length} counted
        </Text>

        <SearchField value={query} onChangeText={setQuery} placeholder="Find an item in your list" label="Find an item in your list" />
        {found.length ? (
          <Card>
            {found.map((i) => (
              <ListRow key={i.id} title={itemTitle(data, i)} entry={latest.get(i.id)} onPress={() => {
                  choose(i.id);
                  setQuery('');
                }} />
            ))}
          </Card>
        ) : null}

        {current ? (
          <View className="gap-3 rounded-card border-2 border-green bg-paper-card p-card">
            <Text className="font-label text-caption uppercase tracking-wider text-green-ink">Counting now</Text>
            <Text accessibilityRole="header" className="font-display text-heading text-ink">
              {itemTitle(data, current)}
            </Text>
            {locked ? (
              <StatusCard
                tone="grey"
                icon="lock"
                title={`You counted ${currentCount!.count.counted}`}
                message={`You've sent your end of day, so this count is locked. Ask ${owner} if it needs changing.`}
              />
            ) : (
              <>
                <Text className="font-body text-body text-ink-muted">Count what is on the shelf and type how many pieces you see.</Text>
                <TextField
                  label="Pieces on the shelf"
                  size="lg"
                  value={typed}
                  onChangeText={(t) => setTyped(t.replace(/[^0-9]/g, '').slice(0, 5))}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  placeholder="0"
                  helper={number !== null && current.piecesPerPack > 1 ? `= ${describePieces(number, current.piecesPerPack, current.packWord)}` : undefined}
                />
                {current.piecesPerPack > 1 ? (
                  <Button
                    label={`+ 1 ${current.packWord} (${current.piecesPerPack})`}
                    variant="secondary"
                    fullWidth={false}
                    onPress={() => setTyped(String((number ?? 0) + current.piecesPerPack))}
                  />
                ) : null}
                {currentCount ? (
                  <Text className="font-body text-small text-ink-muted">You counted {currentCount.count.counted} earlier. Saving changes it.</Text>
                ) : null}
              </>
            )}
          </View>
        ) : (
          <StatusCard tone="green" title="Everything on your list is counted" message={`${owner} will check your counts. You can still change them until you send your end of day.`} />
        )}

        {done.length ? (
          <Card title="You counted" aside="Tap to change">
            {done.map((i) => (
              <ListRow key={i.id} title={itemTitle(data, i)} entry={latest.get(i.id)} onPress={() => choose(i.id)} />
            ))}
          </Card>
        ) : null}
      </ScrollView>

      <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        {current && !locked ? (
          <Button label="Save count" icon="check-circle" disabled={number === null} onPress={save} />
        ) : (
          <Button label="Finish" icon="check-circle" onPress={finish} />
        )}
        {current && !locked ? <Button label="Finish for now" variant="link" onPress={finish} /> : null}
        <Text className="text-center font-body text-small text-ink-muted">Each count is sent to {owner} when you save it.</Text>
      </View>
    </SafeAreaView>
  );
}

/** One item in the list: the salesperson's own number only, never the records. */
function ListRow({
  title,
  entry,
  onPress,
}: {
  title: string;
  entry?: { count: { counted: number }; locked: boolean };
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={entry ? `${title}, you counted ${entry.count.counted}${entry.locked ? ', locked' : ''}` : `${title}, not counted yet`}
      onPress={onPress}
      className="min-h-tap flex-row items-center gap-2 rounded-sm active:bg-paper-sunk">
      <Icon name={entry ? (entry.locked ? 'lock' : 'check') : 'minus'} size={18} color={entry ? colors.green.ink : colors.ink.muted} />
      <Text className="flex-1 font-body-semibold text-body text-ink">{title}</Text>
      <Text className="font-body-semibold text-small text-ink-muted">{entry ? entry.count.counted : 'Not counted'}</Text>
    </Pressable>
  );
}
