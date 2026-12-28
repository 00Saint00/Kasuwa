/**
 * One round of syncing: FETCH what changed in Supabase, then SEND what changed on this phone. No React and no
 * Supabase in here (the server is passed in), so what happens when things go wrong can be tested.
 *
 * Two promises:
 * - A record counts as sent only when Supabase has accepted it. If Supabase is having trouble it is tried again
 *   next round; if Supabase refuses it (it breaks a rule) it is left alone until the app is opened again.
 * - A record another phone saved a moment "late" is never skipped. Supabase stamps a change when saving STARTS, so
 *   a slow save can turn up after a newer one we already have. We look back a little until that can't happen.
 */
import { fingerprint, recordKey, toRecords, type ShopRecord, type SyncWho } from './sync.ts';
import type { ShopData } from './types';

export type FetchedRecord = ShopRecord & { updated_at: string };
export type ServerError = { code?: string; message: string };

export type SyncServer = {
  /** Records changed at or after `from` (all of them when null), oldest change first, at most `limit`. */
  fetch: (from: string | null, limit: number) => Promise<{ rows: FetchedRecord[]; error: ServerError | null }>;
  /** Saves these records: all of them, or none if there is an error. */
  send: (records: ShopRecord[]) => Promise<ServerError | null>;
};

/** What the phone remembers between rounds (saved on the phone). */
export type SyncMemory = {
  /** The last version of each record known to be in Supabase. */
  pushed: Record<string, string>;
  /** The newest change fetched so far, by Supabase's clock. */
  pulledUpTo: string | null;
  /** When that last moved, by this phone's clock. */
  movedAt?: number;
  /** True once we have looked again long enough after that for every slow save to have landed. */
  settled?: boolean;
  /** What this phone could see last round (accessOf). */
  access?: string;
};

export type RoundResult = {
  /** Records Supabase accepted this round. */
  accepted: ShopRecord[];
  /** Set when Supabase couldn't be reached or had trouble. What wasn't sent goes next round. */
  trouble: ServerError | null;
};

const PAGE = 1000;
const CHUNK = 200;
/** Supabase stops a save after a few seconds, so a minute is plenty. */
export const LOOK_BACK = 60_000;
/** After this many failures in one round Supabase is probably down: stop asking until the next round. */
const GIVE_UP_AFTER = 3;
const GONE = 'removed';

/**
 * True when Supabase said no to the record itself, so sending it again can't help: our own rules (P0001), not
 * allowed (42501), or data that doesn't fit (classes 22 and 23). Anything else is treated as passing trouble.
 */
export function isRefusal(error: ServerError): boolean {
  return /^(P0001|42501|2[23].{3})$/.test(error.code ?? '');
}

/** Records changed on this phone that Supabase doesn't have yet, leaving out versions it has already refused. */
export function unsentRecords(d: ShopData, who: SyncWho, pushed: Record<string, string>, refused: Map<string, string>): ShopRecord[] {
  return toRecords(d, who).filter((r) => {
    const print = fingerprint(r.data);
    return pushed[recordKey(r)] !== print && refused.get(recordKey(r)) !== print;
  });
}

/** Where to start fetching: a little before the newest change we have, unless nothing older can still turn up. */
function startFrom(m: SyncMemory): string | null {
  if (!m.pulledUpTo || m.settled) return m.pulledUpTo;
  return new Date(Date.parse(m.pulledUpTo) - LOOK_BACK).toISOString();
}

/** `memory` and `refused` are updated as the round goes, so nothing achieved is lost if it stops half way. */
export async function syncRound(input: {
  who: SyncWho;
  memory: SyncMemory;
  /** Key and version of records Supabase refused. Kept only while the app is open. */
  refused: Map<string, string>;
  server: SyncServer;
  /** The shop as it is right now. */
  current: () => ShopData;
  /** Puts fetched records into the shop. */
  apply: (rows: ShopRecord[]) => void;
  now?: () => number;
}): Promise<RoundResult> {
  const { who, memory, refused, server, current, apply, now = Date.now } = input;
  const accepted: ShopRecord[] = [];

  // 1. Fetch what changed in Supabase.
  const startedAt = now();
  let from = startFrom(memory);
  let newest = memory.pulledUpTo;
  for (;;) {
    const { rows: fetched, error } = await server.fetch(from, PAGE);
    if (error) return { accepted, trouble: error };
    // Skip versions we already have: looking back fetches some twice, and an edit made here since must not be undone.
    const rows = fetched.filter((r) => memory.pushed[recordKey(r)] !== (r.deleted ? GONE : fingerprint(r.data)));
    if (rows.length) {
      apply(rows);
      // What came from Supabase is, by definition, already there: don't send it back.
      for (const r of rows) memory.pushed[recordKey(r)] = r.deleted ? GONE : fingerprint(r.data);
    }
    const last = fetched.at(-1)?.updated_at ?? null;
    if (last && (!newest || Date.parse(last) >= Date.parse(newest))) newest = last;
    if (fetched.length < PAGE || last === from) break;
    from = last;
  }
  if (newest !== memory.pulledUpTo) {
    memory.pulledUpTo = newest;
    memory.movedAt = startedAt;
    memory.settled = false;
  } else if (newest && !memory.settled) {
    // Unknown (saved by an older version), or the phone's clock was turned back: start the wait again.
    if (memory.movedAt === undefined || startedAt < memory.movedAt) memory.movedAt = startedAt;
    else if (startedAt - memory.movedAt >= LOOK_BACK) memory.settled = true;
  }

  // 2. Send what changed here.
  const ok = (records: ShopRecord[]) => {
    for (const r of records) {
      memory.pushed[recordKey(r)] = fingerprint(r.data);
      refused.delete(recordKey(r));
      accepted.push(r);
    }
  };
  let trouble: ServerError | null = null;
  let failures = 0;
  const unsent = unsentRecords(current(), who, memory.pushed, refused);
  for (let n = 0; n < unsent.length; n += CHUNK) {
    const chunk = unsent.slice(n, n + CHUNK);
    const error = await server.send(chunk);
    if (!error) {
      ok(chunk);
      continue;
    }
    // No code means Supabase wasn't reached at all.
    if (!error.code) return { accepted, trouble: error };
    // One record can stop the whole batch: send them one by one so the rest still go.
    for (const r of chunk) {
      const one = await server.send([r]);
      if (!one) ok([r]);
      else if (isRefusal(one)) {
        refused.set(recordKey(r), fingerprint(r.data));
        console.warn(`Ṣówóná sync: Supabase refused ${recordKey(r)}: ${one.message}`);
      } else {
        trouble = one;
        failures += 1;
        if (!one.code || failures >= GIVE_UP_AFTER) return { accepted, trouble };
      }
    }
  }
  return { accepted, trouble };
}
