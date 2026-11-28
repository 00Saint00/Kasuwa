import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { colors } from '@/theme';

import { Icon } from './Icon';

type Props = {
  title: string;
  /** Small line under the title, e.g. "Step 1 of 2". */
  subtitle?: string;
  /** Show the back button. Defaults to router.back(). */
  back?: boolean | (() => void);
  /** One text action at the right, e.g. "Edit", "Save", "Mark all read". */
  action?: { label: string; onPress: () => void };
  /** Free text at the right instead of an action, e.g. "Tue 24 Nov". */
  aside?: string;
};

/** Screen title row: [←] Title ......... Action. The title is the screen's one heading. */
export function ScreenHeader({ title, subtitle, back, action, aside }: Props) {
  const onBack = typeof back === 'function' ? back : () => router.back();

  return (
    <View className="min-h-tap flex-row items-center gap-3">
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          className="h-tap w-tap items-center justify-center rounded-sm border border-paper-line bg-paper-card active:bg-paper-sunk">
          <Icon name="arrow-left" size={22} color={colors.ink.DEFAULT} />
        </Pressable>
      ) : null}
      <View className="flex-1">
        {subtitle ? <Text className="font-body-semibold text-small text-ink-muted">{subtitle}</Text> : null}
        <Text accessibilityRole="header" className="font-display text-title text-ink" numberOfLines={2}>
          {title}
        </Text>
      </View>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          className="min-h-tap justify-center rounded-sm px-2 active:bg-paper-sunk">
          <Text className="font-label text-label text-green">{action.label}</Text>
        </Pressable>
      ) : aside ? (
        <Text className="font-body-semibold text-small text-ink-muted">{aside}</Text>
      ) : null}
    </View>
  );
}
