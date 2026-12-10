/** One Help guide: numbered steps in the words the buttons use, and a button to do it now. */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, EmptyState, ScreenHeader } from '@/components/ui';
import { forRole, GUIDES } from '@/data/help';
import { useSession } from '@/lib/session';

export default function HelpGuideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const owner = useSession().role === 'owner';
  const guide = forRole(GUIDES, owner).find((g) => g.id === id);

  if (!guide) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Help" back />
        <EmptyState icon="info" title="Guide not found" message="Go back to Help and choose another." />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title={guide.title} back />
        <View className="gap-0.5">
          <Text className="font-body text-body text-ink-muted">{guide.summary}</Text>
          <Text className="font-label text-small text-green-ink">{guide.time}</Text>
        </View>
        {guide.steps.map((step, i) => (
          <View key={i} className="flex-row gap-3 rounded-card border border-paper-line bg-paper-card p-card">
            <View className="h-9 w-9 items-center justify-center rounded-full bg-green">
              <Text className="font-label text-label text-paper-card">{i + 1}</Text>
            </View>
            <Text className="flex-1 font-body text-body text-ink">{step}</Text>
          </View>
        ))}
      </ScrollView>

      {guide.start ? (
        <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
          <Button label="Do it now" iconRight="arrow-right" onPress={() => router.push(guide.start as Href)} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
