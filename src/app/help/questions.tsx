/** Common questions: tap a question to open its answer. */
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, ScreenHeader } from '@/components/ui';
import { forRole, QUESTIONS } from '@/data/help';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

export default function HelpQuestionsScreen() {
  const owner = useSession().role === 'owner';
  const questions = forRole(QUESTIONS, owner);
  const [open, setOpen] = useState<number | null>(null);

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-2 px-gutter pb-6 pt-3">
        <ScreenHeader title="Common questions" back />
        <Text className="font-body text-body text-ink-muted">Tap a question to see the answer.</Text>
        {questions.map((item, i) => {
          const shown = open === i;
          return (
            <View key={item.q} className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: shown }}
                onPress={() => setOpen(shown ? null : i)}
                className="min-h-tap flex-row items-center gap-2 px-card py-3 active:bg-paper-sunk">
                <Text className="flex-1 font-label text-label text-ink">{item.q}</Text>
                <Icon name={shown ? 'chevron-up' : 'chevron-down'} size={20} color={colors.ink.muted} />
              </Pressable>
              {shown ? <Text className="px-card pb-3 font-body text-body text-ink-muted">{item.a}</Text> : null}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
