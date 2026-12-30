/**
 * The PIN that opens the app on one phone. It never leaves the phone and is not the password: a person still signs
 * in with their password once on each phone. A few wrong tries and only the password will do.
 */
export type SavedLock =
  /** `hash` is of the salt and the PIN, so the PIN itself is never written down. */
  | { kind: 'pin'; salt: string; hash: string; fingerprint: boolean; wrong: number }
  /** They said "Not now". Don't ask again; it is still under PIN and fingerprint. */
  | { kind: 'declined' };
export type PinLock = Extract<SavedLock, { kind: 'pin' }>;

export const MOST_WRONG_PINS = 5;
/** Answering a call or checking a message doesn't lock the shop; leaving the phone lying about does. */
export const LOCK_AFTER_MS = 5 * 60_000;

export const triesLeft = (lock: PinLock): number => Math.max(MOST_WRONG_PINS - lock.wrong, 0);

/** Away since `leftAt`. A clock that has gone backwards locks too. */
export const awayTooLong = (leftAt: number, now: number): boolean => now < leftAt || now - leftAt >= LOCK_AFTER_MS;

/** What was read from the phone. Anything unreadable counts as locked with no tries left: only the password opens it. */
export function readSaved(text: string | null): SavedLock | null {
  if (text === null) return null;
  try {
    const v = JSON.parse(text) as SavedLock;
    if (v.kind === 'declined') return { kind: 'declined' };
    if (v.kind === 'pin' && v.salt && v.hash && Number.isInteger(v.wrong)) return { ...v, fingerprint: v.fingerprint === true };
  } catch {
    // Falls through.
  }
  return UNREADABLE;
}
export const UNREADABLE: PinLock = { kind: 'pin', salt: '', hash: '', fingerprint: false, wrong: MOST_WRONG_PINS };

/**
 * One try at the PIN. `save` is called with the try already counted before the answer is known, so closing the app
 * quickly doesn't win extra tries.
 */
export async function tryPin(
  lock: PinLock,
  pin: string,
  hashOf: (salt: string, pin: string) => Promise<string>,
  save: (lock: PinLock) => Promise<void>,
): Promise<{ ok: boolean; lock: PinLock }> {
  if (triesLeft(lock) === 0) return { ok: false, lock };
  const counted = { ...lock, wrong: lock.wrong + 1 };
  await save(counted);
  if ((await hashOf(lock.salt, pin)) !== lock.hash) return { ok: false, lock: counted };
  const cleared = { ...lock, wrong: 0 };
  await save(cleared);
  return { ok: true, lock: cleared };
}
