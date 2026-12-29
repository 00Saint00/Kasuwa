import { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/theme';

/**
 * Wraps the whole app and lifts it above the keyboard, so what you type in and the buttons under it stay in
 * view on every screen. New Android draws the app behind the keyboard and no longer makes room by itself.
 *
 * The safe area sits inside on purpose: once the app ends at the keyboard, the space kept for the phone's own
 * buttons goes away too, instead of leaving a gap.
 */
export function KeyboardRoom({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.paper.DEFAULT }}>
      <SafeAreaProvider>{children}</SafeAreaProvider>
    </KeyboardAvoidingView>
  );
}

/** True while the phone's keyboard is showing. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false));
    return () => {
      shown?.remove();
      hidden?.remove();
    };
  }, []);
  return open;
}
