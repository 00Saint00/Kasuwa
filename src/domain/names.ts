/**
 * Matching names people type: customers ("Mama Chidi") and products ("Semovita 2kg").
 * Shopkeepers type fast and differently each time, so "mama chidi", "Mama  Chidi" and "Mama Chidi's"
 * must all find the same person instead of creating a second one.
 */

/** Lower case, no apostrophes or dots, possessive "'s" dropped, single spaces. */
export function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’`]s\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Same name once normalised. */
export const sameName = (a: string, b: string) => normaliseName(a) !== '' && normaliseName(a) === normaliseName(b);

/**
 * Names that match what has been typed so far: every typed word must start a word in the name.
 * "chi" finds "Mama Chidi"; "ma ch" finds "Mama Chidi"; "emeka" finds "Mr Emeka". Best matches first.
 */
export function matchNames<T>(query: string, list: readonly T[], nameOf: (x: T) => string, limit = 5): T[] {
  const words = normaliseName(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const scored = list
    .map((x) => {
      const nameWords = normaliseName(nameOf(x)).split(' ');
      if (!words.every((w) => nameWords.some((n) => n.startsWith(w)))) return null;
      // Exact name first, then names that start with the first typed word, then the rest A–Z.
      const exact = sameName(query, nameOf(x)) ? 0 : 1;
      const starts = nameWords[0].startsWith(words[0]) ? 0 : 1;
      return { x, rank: exact * 2 + starts, name: nameOf(x) };
    })
    .filter((s): s is { x: T; rank: number; name: string } => s !== null)
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
  return scored.slice(0, limit).map((s) => s.x);
}
