import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Text, View } from 'react-native';

import { colors } from '@/theme';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';

/* ---------- Empty state ---------- */

type EmptyProps = {
  icon: IconName;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void; icon?: IconName };
};

/** "No stock yet" pattern: soft icon circle, title, one plain sentence, one action. */
export function EmptyState({ icon, title, message, action }: EmptyProps) {
  return (
    <View className="items-center gap-3 px-4 py-8">
      <View className="h-20 w-20 items-center justify-center rounded-full bg-green-tint">
        <Icon name={icon} size={36} color={colors.green.ink} />
      </View>
      <Text accessibilityRole="header" className="text-center font-display text-heading text-ink">
        {title}
      </Text>
      {message ? <Text className="text-center font-body text-body text-ink-muted">{message}</Text> : null}
      {action ? (
        <View className="mt-2 self-stretch">
          <Button label={action.label} icon={action.icon ?? 'plus'} variant="secondary" onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

/* ---------- Offline banner ---------- */

/** Calm, not alarming: work carries on offline and sends when there's network. */
export function OfflineBanner({ message = 'Offline — saved on your phone' }: { message?: string }) {
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLabel={message}
      className="min-h-tap flex-row items-center gap-2 rounded-field border border-amber-line bg-amber-tint px-4 py-2">
      <Icon name="wifi-off" size={20} color={colors.amber.ink} />
      <Text className="flex-1 font-label text-label text-amber-ink">{message}</Text>
    </View>
  );
}

/* ---------- Error with retry ---------- */

export function ErrorRetry({ title, message, onRetry }: { title: string; message?: string; onRetry: () => void }) {
  return (
    <View
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-3 rounded-card border border-paper-line bg-paper-card p-card">
      <Icon name="alert-circle" size={22} color={colors.red.DEFAULT} />
      <View className="flex-1">
        <Text className="font-label text-label text-ink">{title}</Text>
        {message ? <Text className="font-body text-small text-ink-muted">{message}</Text> : null}
      </View>
      <Button label="Try again" fullWidth={false} className="flex-none" onPress={onRetry} />
    </View>
  );
}

/* ---------- Loading skeleton ---------- */

// Browsers have no native animation driver; Android and iOS do.
const NATIVE_DRIVER = Platform.OS !== 'web';

/** Grey placeholder block that gently pulses (still if the phone asks for reduced motion). */
export function Skeleton({ className = 'h-5 w-full' }: { className?: string }) {
  // Created once and kept for the component's life (lazy useState, not a ref read during render).
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || cancelled) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: NATIVE_DRIVER }),
          Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: NATIVE_DRIVER }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ opacity }}
      className={`rounded-sm bg-paper-sunk ${className}`}
    />
  );
}

/** A card-shaped loading block, announced once as "Loading". */
export function LoadingCard() {
  return (
    <View
      accessible
      accessibilityLabel="Loading"
      className="gap-3 rounded-card border border-paper-line bg-paper-card p-card">
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-5 w-1/2" />
      <View className="flex-row gap-3">
        <Skeleton className="h-14 flex-1" />
        <Skeleton className="h-14 flex-1" />
      </View>
    </View>
  );
}
