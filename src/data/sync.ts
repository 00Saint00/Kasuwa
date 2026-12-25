/**
 * Turning the shop into Supabase records (shop_records) and back. Pure, so it can be tested without a phone.
 *
 * - Each list in ShopData is one `kind`; each entry is one record, keyed by its id.
 * - Worked-out values never leave the phone: pieces and buying prices on products, buying prices on sale lines.
 *   The database refuses them (supabase/migrations/20261219090000_sync_locks.sql).
 * - Staff send only what is theirs and what they may write. Everything else would be refused anyway.
 */
import type { ShopData } from './types';

export type ShopRecord = { kind: string; id: string; data: Record<string, unknown>; deleted?: boolean };

/** Who this phone is, in the shop. */
export type SyncWho = { shopId: string; personId: string; isOwner: boolean };

type ListKey = Exclude<keyof ShopData, 'shop' | 'opening' | 'alertsSeenAt' | 'serverStock'>;

/** Which list each kind of record lives in. */
const LISTS: Record<string, ListKey> = {
  person: 'people',
  family: 'families',
  item: 'items',
  batch: 'batches',
  sale: 'sales',
  expense: 'expenses',
  handover: 'handovers',
  price_change: 'priceChanges',
  customer: 'customers',
  debt_payment: 'debtPayments',
  stock_check: 'stockChecks',
  staff_count: 'staffCounts',
  count_request: 'countRequests',
  cost_fix: 'costFixes',
};

/** What staff may write, and the field that says whose it is (mirrors the database rules). */
const STAFF_WRITES: Record<string, string> = {
  sale: 'staffId',
  handover: 'staffId',
  staff_count: 'byId',
  debt_payment: 'byId',
  customer: 'addedById',
};

/** Dates become text, undefined disappears: exactly what the database will hold. */
const plain = (v: unknown): Record<string, unknown> => JSON.parse(JSON.stringify(v));

/** Leaves buying prices off sale lines: in the lines, in every earlier version, and in a change request. */
function saleForServer(sale: Record<string, unknown>): Record<string, unknown> {
  const strip = (lines: unknown) =>
    Array.isArray(lines) ? lines.map(({ unitCost: _cost, ...l }: Record<string, unknown>) => l) : lines;
  const { synced: _synced, ...rest } = sale;
  const edits = Array.isArray(rest.edits)
    ? rest.edits.map((e: Record<string, unknown>) => ({ ...e, before: { ...(e.before as object), lines: strip((e.before as Record<string, unknown>)?.lines) } }))
    : rest.edits;
  const changeRequest = rest.changeRequest
    ? { ...(rest.changeRequest as object), lines: strip((rest.changeRequest as Record<string, unknown>).lines) }
    : undefined;
  return plain({ ...rest, lines: strip(rest.lines), edits, changeRequest });
}

/** Every record this phone may send. */
export function toRecords(d: ShopData, who: SyncWho): ShopRecord[] {
  const out: ShopRecord[] = [];
  if (who.isOwner) out.push({ kind: 'shop', id: 'shop', data: plain(d.shop) });
  for (const [kind, list] of Object.entries(LISTS)) {
    for (const entry of (d[list] ?? []) as unknown as Record<string, unknown>[]) {
      if (!who.isOwner) {
        const field = STAFF_WRITES[kind];
        if (!field || entry[field] !== who.personId) continue;
      }
      let data: Record<string, unknown>;
      if (kind === 'sale') data = saleForServer(entry);
      else if (kind === 'item') {
        const { pieces: _p, avgCost: _a, lastCost: _l, ...item } = entry;
        data = plain(item);
      } else data = plain(entry);
      out.push({ kind, id: String(entry.id), data });
    }
  }
  if (who.isOwner) {
    for (const [itemId, s] of Object.entries(d.opening ?? {})) out.push({ kind: 'opening', id: itemId, data: plain({ itemId, ...s }) });
  }
  return out;
}

export const recordKey = (r: { kind: string; id: string }) => `${r.kind}/${r.id}`;

/** The same text for the same content, whatever order the keys come back in from the database. */
export function fingerprint(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(fingerprint).join(',')}]`;
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${fingerprint(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
/** Text dates back into dates. */
function revive<T>(value: T): T {
  return JSON.parse(JSON.stringify(value), (_k, v) => (typeof v === 'string' && ISO_DATE.test(v) ? new Date(v) : v));
}

/** Puts records fetched from Supabase into the shop: new ones added, changed ones replaced, removed ones dropped. */
export function applyRecords(d: ShopData, records: ShopRecord[]): ShopData {
  if (records.length === 0) return d;
  const next: ShopData = { ...d };
  const changed = new Map<ListKey, Map<string, Record<string, unknown> | null>>();
  for (const r of records) {
    if (r.kind === 'shop') {
      if (!r.deleted) next.shop = { ...next.shop, ...revive(r.data) };
      continue;
    }
    if (r.kind === 'opening') {
      const { itemId: _id, ...s } = revive(r.data) as Record<string, number>;
      const opening = { ...(next.opening ?? {}) };
      if (r.deleted) delete opening[r.id];
      else opening[r.id] = s as unknown as NonNullable<ShopData['opening']>[string];
      next.opening = opening;
      continue;
    }
    const list = LISTS[r.kind];
    if (!list) continue;
    if (!changed.has(list)) changed.set(list, new Map());
    changed.get(list)!.set(r.id, r.deleted ? null : revive(r.data));
  }
  for (const [list, byId] of changed) {
    const current = (next[list] ?? []) as unknown as Record<string, unknown>[];
    const kept = current
      .filter((e) => byId.get(String(e.id)) !== null)
      .map((e) => {
        const fresh = byId.get(String(e.id));
        if (!fresh) return e;
        byId.delete(String(e.id));
        // Keep what never leaves the phone: worked-out stock on products, and a sale is now known to be sent.
        return list === 'sales' ? { ...e, ...fresh, synced: true } : { ...e, ...fresh };
      });
    const added = [...byId.values()]
      .filter((e): e is Record<string, unknown> => e !== null)
      .map((e) => (list === 'sales' ? { ...e, synced: true } : e));
    (next as Record<string, unknown>)[list] = [...kept, ...added];
  }
  return next;
}
