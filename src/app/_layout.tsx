import '../global.css';

import { Baloo2_700Bold } from '@expo-google-fonts/baloo-2';
import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
} from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo } from 'react';

import { LockGate } from '@/components/lock/LockGate';
import { KeyboardRoom, SheetHost, ToastProvider, useToast } from '@/components/ui';
import { createEmptyShop, createSampleShop } from '@/data/sample';
import { ShopStoreProvider } from '@/data/store';
import { AccountProvider, useAccount } from '@/lib/account';
import { LockProvider } from '@/lib/lock';
import { SessionProvider, useSession } from '@/lib/session';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  // Fonts are bundled with the app, so they load on a phone with no data.
  const [loaded, error] = useFonts({
    Baloo2_700Bold,
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  // If a font fails we still show the app in the system font rather than a blank screen.
  if (!loaded && !error) return null;

  return (
    <KeyboardRoom>
      <AccountProvider>
      <LockProvider>
        <ShopForAccount>
          <SessionProvider>
            <ToastProvider>
              <StatusBar style="dark" />
              {/* Over the sheets too: a locked app shows nothing of the shop. */}
              <LockGate>
                <SheetHost>
                  <RootStack />
                </SheetHost>
              </LockGate>
            </ToastProvider>
          </SessionProvider>
        </ShopForAccount>
      </LockProvider>
      </AccountProvider>
    </KeyboardRoom>
  );
}

/**
 * Each account keeps its own shop on the phone; the demo keeps the sample shop. Nothing shows until we know
 * who is signed in, so a signed-in owner never sees the welcome screen flash past.
 */
function ShopForAccount({ children }: { children: React.ReactNode }) {
  const account = useAccount();
  const saveKey =
    account.status === 'demo' ? 'kasuwa.shop' : account.status === 'signed-in' ? `kasuwa.shop.${account.membership.shopId}` : 'kasuwa.none';
  const fresh = useCallback(() => {
    if (account.status !== 'signed-in') return createSampleShop(new Date());
    const m = account.membership;
    return createEmptyShop({
      shopName: m.shopName,
      me: { id: m.personId, name: account.name || 'Me', role: m.role },
    });
  }, [account]);

  // Real shops sync with Supabase; the demo never does.
  const m = account.status === 'signed-in' ? account.membership : null;
  const sync = useMemo(
    () => (m ? { shopId: m.shopId, personId: m.personId, isOwner: m.role === 'owner', isManager: m.role === 'manager', seesMoney: m.seesMoney } : undefined),
    [m],
  );

  if (account.status === 'loading') return null;
  return (
    <ShopStoreProvider key={saveKey} saveKey={saveKey} fresh={fresh} sync={sync}>
      {children}
    </ShopStoreProvider>
  );
}

/**
 * Signed out: only the welcome screens. Signed in: the owner and staff (managers too) get completely separate tab groups,
 * so staff never load an owner screen.
 */
function RootStack() {
  const { role } = useSession();
  const account = useAccount();
  const { status, justJoined, joinedShown } = account;
  const inShop = status === 'signed-in' || status === 'demo';

  // Said here, not on the join screen: that screen is gone as soon as the shop opens.
  const toast = useToast();
  const joined = justJoined && account.status === 'signed-in' ? account.membership.shopName : null;
  useEffect(() => {
    if (!joined) return;
    toast.show(`You've joined ${joined}`);
    joinedShown();
  }, [joined, joinedShown, toast]);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper.DEFAULT } }}>
      <Stack.Protected guard={!inShop}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={inShop && role === 'owner'}>
        <Stack.Screen name="(owner)" />
      </Stack.Protected>
      <Stack.Protected guard={inShop && role !== 'owner'}>
        <Stack.Screen name="(staff)" />
      </Stack.Protected>
      <Stack.Screen name="components" />
    </Stack>
  );
}
