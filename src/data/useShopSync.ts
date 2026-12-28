/**
 * Keeps the shop on this phone and the shop in Supabase the same. Offline first: everything is saved on the
 * phone straight away (store.tsx); this sends and fetches whenever there is data.
 *
 * One round (syncRound.ts): FETCH what changed in Supabase since last time, then SEND what changed here, then
 * (staff) get the stock totals. Fetching first means a phone that was just reinstalled can never wipe the shop
 * with its empty copy.
 * It runs on opening, a few seconds after every change, every minute, and when the app comes back to the front.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

import { accessOf, applyRecords, keepAllowed, recordKey, toRecords, type SyncWho } from './sync';
import { syncRound, unsentRecords, type FetchedRecord, type SyncMemory, type SyncServer } from './syncRound';
import type { ShopData } from './types';

export type SyncStatus = {
  /** 'off' for the demo shop. */
  state: 'off' | 'waiting' | 'sending' | 'offline' | 'done';
  /** Changes on this phone not sent yet. */
  unsent: number;
  /** When this phone last finished a round. */
  lastDone?: Date;
  /** Records Supabase refused (they stay on this phone, not marked as sent). Shouldn't happen; kept so we can see it. */
  refused: number;
};

const EVERY = 60_000;
const AFTER_CHANGE = 3_000;

const serverFor = (shopId: string): SyncServer => ({
  fetch: async (from, limit) => {
    let q = supabase.from('shop_records').select('kind,id,data,deleted,updated_at').eq('shop_id', shopId);
    if (from) q = q.gte('updated_at', from);
    const { data, error } = await q.order('updated_at').limit(limit);
    return { rows: (data ?? []) as FetchedRecord[], error };
  },
  send: async (records) => {
    const rows = records.map((r) => ({ shop_id: shopId, kind: r.kind, id: r.id, data: r.data, deleted: false }));
    const { error } = await supabase.from('shop_records').upsert(rows, { onConflict: 'shop_id,kind,id' });
    return error;
  },
});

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
  const saved = useRef<SyncMemory | null>(null);
  const refused = useRef(new Map<string, string>());
  const running = useRef(false);
  useEffect(() => {
    rawRef.current = raw;
  }, [raw]);

  const unsentNow = useCallback(
    (d: ShopData, w: SyncWho) => unsentRecords(d, w, saved.current?.pushed ?? {}, refused.current),
    [],
  );

  const round = useCallback(async () => {
    if (!who || !loaded || running.current) return;
    running.current = true;
    const key = `${saveKey}.sync`;
    try {
      if (!saved.current) {
        const text = await AsyncStorage.getItem(key);
        saved.current = text ? (JSON.parse(text) as SyncMemory) : { pushed: {}, pulledUpTo: null };
      }
      const s = saved.current;
      setStatus((st) => ({ ...st, state: 'sending' }));

      // The owner changed what this person may see: take off what they may not, and fetch from the beginning.
      const access = accessOf(who);
      if (s.access !== access) {
        // Phones from before managers existed have nothing noted; owners and salespeople see what they always did.
        if (s.access || who.isManager) {
          setData((d) => keepAllowed(d, who));
          rawRef.current = keepAllowed(rawRef.current, who);
          // Forget only what was taken off, so those records count as new if they come back.
          const kept = new Set(toRecords(rawRef.current, { ...who, isOwner: true }).map(recordKey));
          for (const k of Object.keys(s.pushed)) if (!kept.has(k)) delete s.pushed[k];
          s.pulledUpTo = null;
          s.settled = false;
          refused.current.clear();
        }
        s.access = access;
      }

      // Fetch, then send.
      const { accepted, trouble } = await syncRound({
        who,
        memory: s,
        refused: refused.current,
        server: serverFor(who.shopId),
        current: () => rawRef.current,
        apply: (rows) => {
          setData((d) => applyRecords(d, rows));
          rawRef.current = applyRecords(rawRef.current, rows);
        },
      });
      const sentSales = new Set(accepted.filter((r) => r.kind === 'sale').map((r) => r.id));
      if (sentSales.size) setData((d) => ({ ...d, sales: d.sales.map((x) => (sentSales.has(x.id) ? { ...x, synced: true } : x)) }));
      await AsyncStorage.setItem(key, JSON.stringify(s));
      if (trouble) throw trouble;

      // Phones that can't see every sale and delivery: pieces left, worked out by Supabase.
      if (!who.isOwner && !who.seesMoney) {
        const { data, error } = await supabase.rpc('shop_stock', { target: who.shopId });
        if (error) throw error;
        const pieces: Record<string, number> = {};
        for (const r of (data ?? []) as { item_id: string; pieces: number }[]) pieces[r.item_id] = Number(r.pieces);
        setData((d) => ({ ...d, serverStock: { at: new Date(), pieces } }));
      }

      setStatus({ state: 'done', unsent: unsentNow(rawRef.current, who).length, lastDone: new Date(), refused: refused.current.size });
    } catch {
      // No data, or Supabase can't be reached or has trouble: what wasn't sent stays on the phone and goes next time.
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
