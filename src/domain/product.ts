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
  /** An existing family, or null with `newFamily` typed. */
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

/** Guess the family from what was typed: "Indomie Chicken" → Indomie. */
export function guessFamily<F extends { id: string; name: string }>(name: string, families: readonly F[]): F | undefined {
  const n = normaliseName(name);
  return families
    .filter((f) => n === normaliseName(f.name) || n.startsWith(normaliseName(f.name) + ' '))
    .sort((a, b) => b.name.length - a.name.length)[0];
}

export function checkNewProduct(
  input: NewProductInput,
  existing: { families: readonly { id: string; name: string }[]; items: readonly { id: string; familyId: string; name: string }[] },
): NewProductCheck {
  const typedFamily = input.newFamily?.trim() ?? '';
  const twin = typedFamily ? existing.families.find((f) => sameName(f.name, typedFamily)) : undefined;
  const familyId = input.familyId ?? twin?.id ?? null;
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
  if (!familyId && !typedFamily) return result('no-family');
  if (!Number.isInteger(input.piecesPerPack) || input.piecesPerPack < 1) return result('pieces');
  if (familyId) {
    const dupe = existing.items.find((i) => i.familyId === familyId && sameName(i.name, variantName));
    if (dupe) return result('already-in-stock', { duplicateOf: dupe.id });
  }
  return result();
}

/** Products already in stock that look like what is being typed: shown under the name so people don't add twins. */
export function similarProducts<T extends { name: string }>(query: string, items: readonly T[], titleOf: (x: T) => string): T[] {
  return matchNames(query, items, titleOf, 3);
}
