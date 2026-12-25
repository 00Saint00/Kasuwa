/**
 * Keeps the shop on this phone and the shop in Supabase the same. Offline first: everything is saved on the
 * phone straight away (store.tsx); this sends and fetches whenever there is data.
 *
 * One round: FETCH what changed in Supabase since last time, then SEND what changed here, then (staff) get the
 * stock totals. Fetching first means a phone that was just reinstalled can never wipe the shop with its empty copy.
 * It runs on opening, a few seconds after every change, every minute, and when the app comes back to the front.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

import { applyRecords, fingerprint, recordKey, toRecords, type ShopRecord, type SyncWho } from './sync';
import type { ShopData } from './types';

export type SyncStatus = {
  /** 'off' for the demo shop. */
  state: 'off' | 'waiting' | 'sending' | 'offline' | 'done';
  /** Changes on this phone not sent yet. */
  unsent: number;
  /** When this phone last finished a round. */
  lastDone?: Date;
  /** Records Supabase refused (they stay on this phone). Shouldn't happen; kept so we can see it. */
  refused: number;
};

type Saved = { pushed: Record<string, string>; pulledUpTo: string | null };

const PAGE = 1000;
const CHUNK = 200;
const EVERY = 60_000;
const AFTER_CHANGE = 3_000;

export function useShopSync(input: {
  who: SyncWho | undefined;
  saveKey: string;
  loaded: boolean;
  raw: ShopData;
  setData: React.Dispatch<React.SetStateAction<ShopData>>;
}): SyncStatus {
  const { who, saveKey, loaded, raw, setData } = input;
  const [status, setStatus] = useState<SyncStatus>({ state: who ? 'waiting' : 'off', unsent: 0, refused: 0 });

  // Always the newest data and record of what was sent, without restarting the timers.
  const rawRef = useRef(raw);
  const saved = useRef<Saved | null>(null);
  const running = useRef(false);
  useEffect(() => {
    rawRef.current = raw;
  }, [raw]);

  const unsentNow = useCallback((d: ShopData, w: SyncWho) => {
    const pushed = saved.current?.pushed ?? {};
    return toRecords(d, w).filter((r) => pushed[recordKey(r)] !== fingerprint(r.data));
  }, []);

  const round = useCallback(async () => {
    if (!who || !loaded || running.current) return;
    running.current = true;
    const key = `${saveKey}.sync`;
    try {
      if (!saved.current) {
        const text = await AsyncStorage.getItem(key);
        saved.current = text ? (JSON.parse(text) as Saved) : { pushed: {}, pulledUpTo: null };
      }
      const s = saved.current;
      setStatus((st) => ({ ...st, state: 'sending' }));

      // 1. Fetch what changed in Supabase.
      let from = s.pulledUpTo;
      for (;;) {
        let q = supabase.from('shop_records').select('kind,id,data,deleted,updated_at').eq('shop_id', who.shopId);
        if (from) q = q.gte('updated_at', from);
        const { data, error } = await q.order('updated_at').limit(PAGE);
        if (error) throw error;
        const fetched = (data ?? []) as (ShopRecord & { updated_at: string })[];
        // An edit made here and not sent yet wins over the copy in Supabase, unless someone else changed it there too.
        const mine = new Set(unsentNow(rawRef.current, who).map(recordKey));
        const rows = fetched.filter((r) => !mine.has(recordKey(r)) || s.pushed[recordKey(r)] !== fingerprint(r.data));
        if (rows.length) {
          setData((d) => applyRecords(d, rows));
          rawRef.current = applyRecords(rawRef.current, rows);
          // What came from Supabase is, by definition, already there: don't send it back.
          for (const r of rows) if (!r.deleted) s.pushed[recordKey(r)] = fingerprint(r.data);
        }
        const last = fetched.at(-1)?.updated_at ?? from;
        if (fetched.length < PAGE || last === from) {
          from = last;
          break;
        }
        from = last;
      }
      s.pulledUpTo = from;

      // 2. Send what changed here.
      let refused = 0;
      const unsent = unsentNow(rawRef.current, who);
      for (let n = 0; n < unsent.length; n += CHUNK) {
        const chunk = unsent.slice(n, n + CHUNK);
        const row = (r: ShopRecord) => ({ shop_id: who.shopId, kind: r.kind, id: r.id, data: r.data, deleted: false });
        const { error } = await supabase.from('shop_records').upsert(chunk.map(row), { onConflict: 'shop_id,kind,id' });
        if (!error) {
          for (const r of chunk) s.pushed[recordKey(r)] = fingerprint(r.data);
          continue;
        }
        if (!error.code && /fetch|network/i.test(error.message)) throw error;
        // One record broke the batch: send them one by one so the rest still go.
        for (const r of chunk) {
          const one = await supabase.from('shop_records').upsert(row(r), { onConflict: 'shop_id,kind,id' });
          if (one.error && !one.error.code) throw one.error;
          if (one.error) {
            refused += 1;
            console.warn(`Kasuwa sync: Supabase refused ${recordKey(r)}: ${one.error.message}`);
          }
          // Refused records are marked too, or they would be retried for ever. They stay on this phone.
          s.pushed[recordKey(r)] = fingerprint(r.data);
        }
      }
      const sentSales = new Set(unsent.filter((r) => r.kind === 'sale').map((r) => r.id));
      if (sentSales.size) setData((d) => ({ ...d, sales: d.sales.map((x) => (sentSales.has(x.id) ? { ...x, synced: true } : x)) }));

      // 3. Staff phones: pieces left, worked out by Supabase.
      if (!who.isOwner) {
        const { data, error } = await supabase.rpc('shop_stock', { target: who.shopId });
        if (error) throw error;
        const pieces: Record<string, number> = {};
        for (const r of (data ?? []) as { item_id: string; pieces: number }[]) pieces[r.item_id] = Number(r.pieces);
        setData((d) => ({ ...d, serverStock: { at: new Date(), pieces } }));
      }

      await AsyncStorage.setItem(key, JSON.stringify(s));
      setStatus({ state: 'done', unsent: 0, lastDone: new Date(), refused });
    } catch {
      // No data, or Supabase can't be reached: everything stays on the phone and goes next time.
      setStatus((st) => ({ ...st, state: 'offline', unsent: unsentNow(rawRef.current, who).length }));
    } finally {
      running.current = false;
    }
  }, [who, loaded, saveKey, setData, unsentNow]);

  // On opening, every minute, and when the app comes back to the front.
  useEffect(() => {
    if (!who || !loaded) return;
    // Started on the next tick, so opening the shop never waits on it.
    const first = setTimeout(round, 0);
    const timer = setInterval(round, EVERY);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && round());
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      sub.remove();
    };
  }, [who, loaded, round]);

  // A few seconds after something changes on this phone (not after changes that came from Supabase).
  useEffect(() => {
    if (!who || !loaded || unsentNow(raw, who).length === 0) return;
    const t = setTimeout(round, AFTER_CHANGE);
    return () => clearTimeout(t);
  }, [raw, who, loaded, round, unsentNow]);

  return status;
}
