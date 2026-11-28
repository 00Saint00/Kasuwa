import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme';

import { Icon } from './Icon';

type ToastMessage = { id: number; text: string; detail?: string };
type ToastApi = { show: (text: string, opts?: { detail?: string }) => void };

const ToastContext = createContext<ToastApi | null>(null);

const SHOW_MS = 3500;

/**
 * Dark pill at the bottom: "Saved on your phone. Will send when there's network. · 3 waiting".
 * Screen readers hear it straight away. It never needs a tap to go away.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const show = useCallback<ToastApi['show']>((text, opts) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), text, detail: opts?.detail });
    AccessibilityInfo.announceForAccessibility(opts?.detail ? `${text} ${opts.detail}` : text);
    timer.current = setTimeout(() => setToast(null), SHOW_MS);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <View
          pointerEvents="none"
          className="absolute left-0 right-0 items-center px-gutter"
          style={{ bottom: Math.max(insets.bottom, 16) + 72 }}>
          <View
            key={toast.id}
            accessibilityLiveRegion="polite"
            className="max-w-full flex-row items-center gap-2 rounded-full bg-ink px-4 py-3">
            <Icon name="check-circle" size={20} color={colors.green.line} />
            <Text className="flex-shrink font-label text-label text-white">{toast.text}</Text>
            {toast.detail ? <Text className="font-body text-small text-paper-line">{toast.detail}</Text> : null}
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}
