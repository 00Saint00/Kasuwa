/**
 * The app's one connection to Supabase. The address and public key come from .env.local (never committed).
 * The sign-in is kept on the phone, so people stay signed in when the app closes.
 *
 * Sign-in is phone number + 6-digit PIN with no SMS for the test phase: the phone number is turned into a
 * login name Supabase accepts (see loginNameFor in domain/login.ts). SMS codes can replace this before launch.
 */
import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** False until .env.local is filled in: the app then keeps working on this phone only. */
export const supabaseReady = !!url && !!key;

export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Keep the sign-in fresh only while the app is open, as Supabase recommends for phones.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
