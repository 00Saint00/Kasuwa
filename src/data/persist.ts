/**
 * Turning the shop into text for the phone's storage and back again. Pure, so it can be tested without a phone.
 *
 * - A version number goes with every save. When the shape of the data changes in an update, bump SAVE_VERSION:
 *   an older save is then thrown away and the app starts from the sample shop instead of crashing.
 * - Dates become text when saved, so they are turned back into dates on loading.
 * - A list added to the data since the save was made starts empty, so small additions don't need a new version.
 */
import type { ShopData, StaffCountList, StockCheckDraft } from './types';

export const SAVE_VERSION = 1;

export type SavedShop = {
  data: ShopData;
  stockCheckDraft: StockCheckDraft | null;
  staffCountLists: Record<string, StaffCountList>;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

export function saveText(shop: SavedShop): string {
  return JSON.stringify({ version: SAVE_VERSION, ...shop });
}

/**
 * The saved shop, or null when there is nothing usable (no save, an older version, or damaged text).
 * `fresh` is a new sample shop, used to fill in anything the save doesn't have yet.
 */
export function loadText(text: string | null, fresh: ShopData): SavedShop | null {
  if (!text) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text, (_key, value) => (typeof value === 'string' && ISO_DATE.test(value) ? new Date(value) : value));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const saved = parsed as Partial<SavedShop> & { version?: number };
  if (saved.version !== SAVE_VERSION || !saved.data || typeof saved.data !== 'object') return null;

  const data = { ...saved.data } as Record<string, unknown>;
  // A shop with no items or no shop details is not worth loading.
  if (!Array.isArray(data.items) || !data.shop) return null;
  for (const [key, value] of Object.entries(fresh)) {
    if (data[key] === undefined) data[key] = Array.isArray(value) ? [] : value;
  }
  return {
    data: data as ShopData,
    stockCheckDraft: saved.stockCheckDraft ?? null,
    staffCountLists: saved.staffCountLists ?? {},
  };
}
