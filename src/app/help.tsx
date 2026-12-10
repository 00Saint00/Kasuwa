/** Screen 29 — Help: short step-by-step guides, common questions, and how to reach us. Small pictures, plain words. */
import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Icon, MenuGroup, MenuRow, ScreenHeader } from '@/components/ui';
import { forRole, GUIDES, QUESTIONS, SUPPORT_HOURS, SUPPORT_WHATSAPP } from '@/data/help';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

export default function HelpScreen() {
  const owner = useSession().role === 'owner';
  const guides = forRole(GUIDES, owner);
  const questions = forRole(QUESTIONS, owner).length;

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <ScreenHeader title="Help" back />
        <Text className="font-display text-heading text-ink">Small pictures, plain words.</Text>

        {guides.map((g) => (
          <Pressable
            key={g.id}
            accessibilityRole="button"
            accessibilityLabel={`${g.title}. ${g.summary} ${g.time}`}
            onPress={() => router.push({ pathname: '/help/[id]', params: { id: g.id } })}
            className="min-h-tap flex-row items-center gap-3 rounded-card border border-paper-line bg-paper-card p-card active:bg-paper-sunk">
            <View className="h-14 w-14 items-center justify-center rounded-card bg-green-tint">
              <Icon name={g.icon} size={28} color={colors.green.ink} />
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="font-label text-label text-ink">{g.title}</Text>
              <Text className="font-body text-small text-ink-muted">{g.summary}</Text>
              <Text className="font-label text-small text-green-ink">{g.time}</Text>
            </View>
            <Icon name="chevron-right" size={20} color={colors.ink.muted} />
          </Pressable>
        ))}

        <MenuGroup>
          <MenuRow first icon="info" label="Common questions" value={`${questions} answers`} onPress={() => router.push('/help/questions')} />
        </MenuGroup>
      </ScrollView>

      {SUPPORT_WHATSAPP ? (
        <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
          <Button
            label="Chat with us on WhatsApp"
            icon="phone"
            onPress={() => Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP}`)}
          />
          <Text className="text-center font-body text-small text-ink-muted">{SUPPORT_HOURS}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}
