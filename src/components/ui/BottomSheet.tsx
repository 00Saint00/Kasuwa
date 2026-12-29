import { useEffect, useState } from 'react';
import { Animated, BackHandler, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';
import { useSheet } from './SheetHost';

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Small text at the right of the title, e.g. "Owner's price ₦300". */
  aside?: string;
  children: React.ReactNode;
};

/**
 * Bottom sheet over a dimmed screen: "What does this mean?", "Change price", "You paid more this time".
 * Tapping the dimmed area or the phone's back button closes it. It sits above the keyboard, and scrolls when
 * a small phone has no room for all of it.
 */
export function BottomSheet(props: SheetProps) {
  useSheet(props.visible ? <Sheet {...props} /> : null);
  return null;
}

function Sheet({ onClose, title, aside, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  // 0 to 1 as it opens. The sheet only fades and moves, never hides, so its first field can take the keyboard at once.
  const [open] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(open, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [open]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose]);

  return (
    <View className="flex-1 justify-end" style={{ paddingTop: insets.top + 8 }}>
      <Animated.View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: open }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          className="flex-1 bg-ink/50"
        />
      </Animated.View>
      <Animated.View
        style={{ flexShrink: 1, opacity: open, transform: [{ translateY: open.interpolate({ inputRange: [0, 1], outputRange: [48, 0] }) }] }}>
        <View
          accessibilityViewIsModal
          className="shrink gap-4 rounded-t-sheet bg-paper-card pt-3">
          <View className="h-1.5 w-12 self-center rounded-full bg-paper-line" />
          <View className="flex-row items-baseline justify-between gap-2 px-gutter">
            <Text accessibilityRole="header" className="flex-1 font-display text-heading text-ink">
              {title}
            </Text>
            {aside ? <Text className="font-body text-small text-ink-muted">{aside}</Text> : null}
          </View>
          <ScrollView
            className="shrink grow-0"
            contentContainerClassName="gap-4 px-gutter"
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
            keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </Animated.View>
    </View>
  );
}

type ConfirmProps = {
  visible: boolean;
  title: string;
  /** Say exactly what will happen, e.g. "The ₦1,250 sale will leave today's totals…". */
  message: string;
  cancelLabel: string;
  confirmLabel: string;
  /** Red confirm button for void and delete. */
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Confirm dialog for void and delete only. Both buttons say what they do — never "OK" / "Cancel". */
export function ConfirmDialog({
  visible,
  title,
  message,
  cancelLabel,
  confirmLabel,
  destructive = false,
  onCancel,
  onConfirm,
}: ConfirmProps) {
  return (
    <BottomSheet visible={visible} onClose={onCancel} title={title}>
      <Text className="font-body text-body text-ink">{message}</Text>
      <View className="flex-row gap-3">
        <Button label={cancelLabel} variant="secondary" fullWidth={false} onPress={onCancel} />
        <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} fullWidth={false} onPress={onConfirm} />
      </View>
    </BottomSheet>
  );
}
