/**
 * The PIN lock on this phone (rules in src/domain/lock.ts). It locks when the app is opened, and after 5 minutes
 * away. Someone who has just typed their password is not asked again.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Keyboard } from 'react-native';

import { awayTooLong, triesLeft, tryPin, type SavedLock } from '@/domain';
import { useAccount } from '@/lib/account';
import { fingerprintKind, hashPin, loadLock, newSalt, removeLock, saveLock, scanFingerprint } from '@/lib/lockStore';

type Lock = {
  /** Undefined while it is being read, null when they have never been asked. */
  saved: SavedLock | null | undefined;
  locked: boolean;
  /** This phone's sensor, if it has one that is set up. */
  sensor: 'fingerprint' | 'face' | null;
  setPin: (pin: string) => Promise<void>;
  /** "Not now", or turning the PIN off. */
  noPin: () => Promise<void>;
  /** Turning it on asks for a scan first. False if that didn't work. */
  setFingerprint: (on: boolean) => Promise<boolean>;
  /** Is this the PIN? Opens the app if it was locked. */
  openWithPin: (pin: string) => Promise<boolean>;
  openWithFingerprint: () => Promise<boolean>;
  /** They typed their password instead: the old PIN is gone, and they are asked for a new one. */
  forgetPin: () => Promise<void>;
};

const LockContext = createContext<Lock | null>(null);

export function LockProvider({ children }: { children: React.ReactNode }) {
  const account = useAccount();
  const ready = account.status !== 'loading';
  // The person, not whether they are in a shop: being turned off and on again by the owner must not unlock the app.
  const id = 'userId' in account ? account.userId : account.status === 'demo' ? 'demo' : null;

  const [held, setHeld] = useState<{ id: string; lock: SavedLock | null } | null>(null);
  const [locked, setLocked] = useState(false);
  const [sensor, setSensor] = useState<Lock['sensor']>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!ready) return;
    // Already signed in as the app opened, not somebody signing in just now.
    const opening = !started.current;
    started.current = true;
    if (!id) return;
    let stopped = false;
    Promise.all([loadLock(id), fingerprintKind()]).then(([was, kind]) => {
      if (stopped) return;
      // They have just typed their password, so earlier wrong PINs are forgotten.
      const lock = !opening && was?.kind === 'pin' && was.hash ? { ...was, wrong: 0 } : was;
      if (lock && lock !== was) saveLock(id, lock).catch(() => {});
      setSensor(kind);
      setLocked(opening && lock?.kind === 'pin');
      setHeld({ id, lock });
    });
    return () => {
      stopped = true;
      setHeld(null);
      setLocked(false);
    };
  }, [id, ready]);

  const saved = !id || held?.id !== id ? undefined : held.lock;
  const hasPin = saved?.kind === 'pin';

  useEffect(() => {
    if (!hasPin) return;
    let leftAt: number | null = null;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') leftAt = Date.now();
      if (s !== 'active') return;
      if (leftAt !== null && awayTooLong(leftAt, Date.now())) {
        Keyboard.dismiss();
        setLocked(true);
      }
      leftAt = null;
      // A finger may have been added or removed in the phone's settings meanwhile.
      fingerprintKind().then(setSensor);
    });
    return () => sub.remove();
  }, [hasPin]);

  const keep = useCallback(
    async (lock: SavedLock) => {
      if (!id) return;
      await saveLock(id, lock);
      setHeld({ id, lock });
    },
    [id],
  );

  const setPin = useCallback(
    async (pin: string) => {
      const salt = newSalt();
      await keep({ kind: 'pin', salt, hash: await hashPin(salt, pin), fingerprint: saved?.kind === 'pin' && saved.fingerprint, wrong: 0 });
    },
    [keep, saved],
  );

  const noPin = useCallback(async () => {
    try {
      await keep({ kind: 'declined' });
    } catch (e) {
      if (saved?.kind === 'pin' || !id) throw e;
      // Only "Not now" couldn't be saved: let them in, and ask again next time.
      setHeld({ id, lock: { kind: 'declined' } });
    }
  }, [id, keep, saved]);

  const setFingerprint = useCallback(
    async (on: boolean) => {
      if (saved?.kind !== 'pin') return false;
      if (on && !(await scanFingerprint('Open Ṣówóná this way next time'))) return false;
      await keep({ ...saved, fingerprint: on });
      return true;
    },
    [keep, saved],
  );

  const openWithPin = useCallback(
    async (pin: string) => {
      if (saved?.kind !== 'pin') return false;
      const r = await tryPin(saved, pin, hashPin, keep);
      if (r.ok) setLocked(false);
      else if (triesLeft(r.lock) === 0) setLocked(true);
      return r.ok;
    },
    [keep, saved],
  );

  const openWithFingerprint = useCallback(async () => {
    if (saved?.kind !== 'pin' || !saved.fingerprint) return false;
    const ok = await scanFingerprint('Open Ṣówóná');
    if (ok) {
      if (saved.wrong) await keep({ ...saved, wrong: 0 });
      setLocked(false);
    }
    return ok;
  }, [keep, saved]);

  const forgetPin = useCallback(async () => {
    if (!id) return;
    await removeLock(id);
    setHeld({ id, lock: null });
    setLocked(false);
  }, [id]);

  const value = useMemo<Lock>(
    () => ({ saved, locked, sensor, setPin, noPin, setFingerprint, openWithPin, openWithFingerprint, forgetPin }),
    [saved, locked, sensor, setPin, noPin, setFingerprint, openWithPin, openWithFingerprint, forgetPin],
  );
  return <LockContext.Provider value={value}>{children}</LockContext.Provider>;
}

export function useLock(): Lock {
  const l = useContext(LockContext);
  if (!l) throw new Error('useLock must be used inside <LockProvider>');
  return l;
}
