/**
 * Back inside a step-by-step screen (counting stock item by item): Back goes to the previous step first, and only
 * leaves the screen when there is no step to go back to. Covers the header arrow and the phone's own back button.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler } from 'react-native';

export function useStepBack<T>(goTo: (step: T) => void, leave: () => void = () => router.back()) {
  const [trail, setTrail] = useState<T[]>([]);

  /** Remember where you were before moving on, so Back can return to it. */
  const remember = useCallback((step: T | undefined) => {
    if (step === undefined) return;
    setTrail((t) => (t.at(-1) === step ? t : [...t, step]));
  }, []);

  const back = useCallback(() => {
    const previous = trail.at(-1);
    if (previous === undefined) {
      leave();
      return;
    }
    setTrail(trail.slice(0, -1));
    goTo(previous);
  }, [trail, goTo, leave]);

  // The phone's back button does the same as the arrow while this screen is showing.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => sub.remove();
    }, [back]),
  );

  return { back, remember, canStepBack: trail.length > 0 };
}
