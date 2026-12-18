/**
 * Adding a new product to the shop's stock (screen 13). Only what is needed to count it:
 * its name, its family, and how it comes (a carton of 40, a pack of 12, a single bag).
 * Prices and how many were bought come next, on Add stock.
 */
import { matchNames, normaliseName, sameName } from './names.ts';

export const PACK_WORDS = ['carton', 'pack', 'crate', 'bag', 'piece'] as const;
export type PackWord = (typeof PACK_WORDS)[number];

export type NewProductInput = {
  name: string;
  /** An existing family, or null with `newFamily` typed. Null with neither saves it in Other. */
  familyId: string | null;
  newFamily?: string;
  packWord: PackWord;
  piecesPerPack: number;
};

export type NewProductCheck = {
  ok: boolean;
  problem?: 'no-name' | 'no-family' | 'family-exists' | 'pieces' | 'already-in-stock';
  /** The name to save for the variant: the family name is taken off the front ("Golden Penny Semovita 2kg" → "Semovita 2kg"). */
  variantName: string;
  /** Set when the new family matches an existing one: use that instead of making a twin. */
  existingFamilyId?: string;
  /** The item it would duplicate, so the screen can offer "Add stock to it instead". */
  duplicateOf?: string;
};

/**
 * "Golden Penny Semovita 2kg" in the Golden Penny family → "Semovita 2kg".
 * Keeps the full name if taking the family off would leave nothing.
 */
export function variantNameFor(name: string, familyName: string | undefined): string {
  const clean = name.replace(/\s+/g, ' ').trim();
  if (!familyName) return clean;
  const f = familyName.trim();
  if (clean.toLowerCase().startsWith(f.toLowerCase() + ' ')) return clean.slice(f.length).trim();
  return clean;
}

/** Where a product goes when no family is chosen. */
export const OTHER_FAMILY = 'Other';

/** Guess the family from what was typed: "Indomie Chicken" → Indomie. */
export function guessFamily<F extends { id: string; name: string }>(name: string, families: readonly F[]): F | undefined {
  const n = normaliseName(name);
  return families
    .filter((f) => n === normaliseName(f.name) || n.startsWith(normaliseName(f.name) + ' '))
    .sort((a, b) => b.name.length - a.name.length)[0];
}

/** Words that say a size or count, not what the product is: 70g, 2kg, 50cl, 1L, x12. */
const SIZE_WORD = /^(x?\d+([.,]\d+)?(g|kg|ml|cl|l|ltr|litre|pcs|pc|x)?|\d+x)$/;

/** The words in a name that say what it is: "Indomie Chicken 70g" → indomie, chicken. */
function meaningWords(name: string): string[] {
  return normaliseName(name)
    .split(' ')
    .filter((w) => w.length >= 3 && !SIZE_WORD.test(w));
}

export type FamilySuggestion<F> =
  /** A family the shop has. `how` says why: the name starts with it, has it somewhere, or looks like products in it. */
  | { kind: 'existing'; family: F; how: 'start' | 'inside' | 'products' }
  /** Nothing matched: the first word of the name as a new family ("Titus Sardine" → Titus). */
  | { kind: 'new'; name: string };

/**
 * Best guess at the family for a new product, in order:
 * 1. the name starts with a family ("Indomie Chicken" → Indomie)
 * 2. a family name is anywhere in it ("Chicken Indomie noodles" → Indomie)
 * 3. it shares words with products already in one family ("Chicken noodles 120g" → Indomie, which has "Chicken 70g")
 * 4. otherwise the first word becomes a new family, unless that is a size or too short.
 */
export function suggestFamily<F extends { id: string; name: string }>(
  name: string,
  families: readonly F[],
  items: readonly { familyId: string; name: string }[],
): FamilySuggestion<F> | undefined {
  const n = normaliseName(name);
  if (!n) return undefined;
  const isOther = (f: { name: string }) => normaliseName(f.name) === normaliseName(OTHER_FAMILY);
  const start = guessFamily(name, families.filter((f) => !isOther(f)));
  if (start) return { kind: 'existing', family: start, how: 'start' };

  const padded = ` ${n} `;
  const inside = families
    .filter((f) => !isOther(f) && normaliseName(f.name))
    .filter((f) => padded.includes(` ${normaliseName(f.name)} `))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (inside) return { kind: 'existing', family: inside, how: 'inside' };

  const words = new Set(meaningWords(name));
  if (words.size) {
    const scores = new Map<string, number>();
    for (const i of items) {
      const shared = meaningWords(i.name).filter((w) => words.has(w)).length;
      if (shared) scores.set(i.familyId, Math.max(scores.get(i.familyId) ?? 0, shared));
    }
    const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
    // Only when one family clearly wins: "Chicken" in two families is no help.
    if (ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1])) {
      const family = families.find((f) => f.id === ranked[0][0]);
      if (family && !isOther(family)) return { kind: 'existing', family, how: 'products' };
    }
  }

  const first = name.trim().split(/\s+/)[0] ?? '';
  const firstNorm = normaliseName(first);
  if (firstNorm.length < 3 || SIZE_WORD.test(firstNorm)) return undefined;
  return { kind: 'new', name: first.charAt(0).toUpperCase() + first.slice(1) };
}

export function checkNewProduct(
  input: NewProductInput,
  existing: { families: readonly { id: string; name: string }[]; items: readonly { id: string; familyId: string; name: string }[] },
): NewProductCheck {
  const typedFamily = input.newFamily?.trim() ?? '';
  const twin = typedFamily ? existing.families.find((f) => sameName(f.name, typedFamily)) : undefined;
  // No family chosen: it goes in Other, made the first time it is needed.
  const other = !input.familyId && !typedFamily ? existing.families.find((f) => sameName(f.name, OTHER_FAMILY)) : undefined;
  const familyId = input.familyId ?? twin?.id ?? other?.id ?? null;
  const familyName = existing.families.find((f) => f.id === familyId)?.name ?? (typedFamily || undefined);
  const variantName = variantNameFor(input.name, familyName);
  const result = (problem?: NewProductCheck['problem'], extra: Partial<NewProductCheck> = {}): NewProductCheck => ({
    ok: !problem,
    problem,
    variantName,
    existingFamilyId: twin?.id,
    ...extra,
  });

  if (normaliseName(input.name) === '') return result('no-name');
  if (!Number.isInteger(input.piecesPerPack) || input.piecesPerPack < 1) return result('pieces');
  if (familyId) {
    const dupe = existing.items.find((i) => i.familyId === familyId && sameName(i.name, variantName));
    if (dupe) return result('already-in-stock', { duplicateOf: dupe.id });
  }
  return result();
}

export type ProductEditCheck = {
  ok: boolean;
  problem?: 'no-name' | 'pieces' | 'already-in-stock';
  /** The name to save, with the family taken off the front. */
  variantName: string;
  /** The other product it would become a twin of. */
  duplicateOf?: string;
};

/** Changing a product's name, family or pack: the same rules as adding one, without counting itself as a twin. */
export function checkProductEdit(
  itemId: string,
  input: { name: string; familyId: string; piecesPerPack: number },
  existing: { families: readonly { id: string; name: string }[]; items: readonly { id: string; familyId: string; name: string }[] },
): ProductEditCheck {
  const familyName = existing.families.find((f) => f.id === input.familyId)?.name;
  const variantName = variantNameFor(input.name, familyName);
  if (normaliseName(input.name) === '') return { ok: false, problem: 'no-name', variantName };
  if (!Number.isInteger(input.piecesPerPack) || input.piecesPerPack < 1) return { ok: false, problem: 'pieces', variantName };
  const dupe = existing.items.find((i) => i.id !== itemId && i.familyId === input.familyId && sameName(i.name, variantName));
  if (dupe) return { ok: false, problem: 'already-in-stock', variantName, duplicateOf: dupe.id };
  return { ok: true, variantName };
}

/** Products already in stock that look like what is being typed: shown under the name so people don't add twins. */
export function similarProducts<T extends { name: string }>(query: string, items: readonly T[], titleOf: (x: T) => string): T[] {
  return matchNames(query, items, titleOf, 3);
}
