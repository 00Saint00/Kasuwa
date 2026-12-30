/** Keeps the PIN lock in the phone's own secure storage. A browser has none, so the web copy uses normal storage. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { readSaved, UNREADABLE, type SavedLock } from '@/domain';

const web = Platform.OS === 'web';
const key = (id: string) => `sowona.lock.${id}`;

export async function loadLock(id: string): Promise<SavedLock | null> {
  try {
    return readSaved(await (web ? AsyncStorage.getItem(key(id)) : SecureStore.getItemAsync(key(id))));
  } catch {
    return UNREADABLE;
  }
}

export const saveLock = (id: string, lock: SavedLock): Promise<void> =>
  web ? AsyncStorage.setItem(key(id), JSON.stringify(lock)) : SecureStore.setItemAsync(key(id), JSON.stringify(lock));

export const removeLock = (id: string): Promise<void> => (web ? AsyncStorage.removeItem(key(id)) : SecureStore.deleteItemAsync(key(id)));

export const hashPin = (salt: string, pin: string): Promise<string> =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);

export const newSalt = (): string => Crypto.randomUUID();

/** What this phone can open with, or null: no sensor, nothing set up in the phone's settings, or one that is too weak. */
export async function fingerprintKind(): Promise<'fingerprint' | 'face' | null> {
  if (web) return null;
  try {
    if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) return null;
    if ((await LocalAuthentication.getEnrolledLevelAsync()) < LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG) return null;
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    return types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT) ? 'fingerprint' : 'face';
  } catch {
    return null;
  }
}

export async function scanFingerprint(why: string): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: why,
      cancelLabel: 'Use PIN',
      fallbackLabel: '',
      // The phone's own PIN must not open the shop: other people may know it.
      disableDeviceFallback: true,
      biometricsSecurityLevel: 'strong',
    });
    return r.success;
  } catch {
    return false;
  }
}
