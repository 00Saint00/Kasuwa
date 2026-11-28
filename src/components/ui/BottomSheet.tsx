import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';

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
 * Tapping the dimmed area or the phone's back button closes it.
 */
export function BottomSheet({ visible, onClose, title, aside, children }: SheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
          className="absolute inset-0 bg-ink/50"
        />
        <View
          accessibilityViewIsModal
          className="gap-4 rounded-t-sheet bg-paper-card px-gutter pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
          <View className="h-1.5 w-12 self-center rounded-full bg-paper-line" />
          <View className="flex-row items-baseline justify-between gap-2">
            <Text accessibilityRole="header" className="flex-1 font-display text-heading text-ink">
              {title}
            </Text>
            {aside ? <Text className="font-body text-small text-ink-muted">{aside}</Text> : null}
          </View>
          {children}
        </View>
      </View>
    </Modal>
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
