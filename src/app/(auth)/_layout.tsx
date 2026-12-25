import { Stack } from 'expo-router';

import { colors } from '@/theme';

/** Welcome, sign-up, sign-in and join: only shown when nobody is signed in. */
export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper.DEFAULT } }} />;
}
