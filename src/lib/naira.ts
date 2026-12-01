/**
 * Naira formatting: ₦12,500 — comma thousands, no kobo unless the amount has kobo.
 *
 * Hand-rolled rather than Intl.NumberFormat so it gives the same result on every Android phone and on web.
 * Amounts are in naira here; when the data layer arrives, money will be stored as integer kobo and
 * converted at the edge (koboToNaira).
 */

export type KoboMode = 'auto' | 'always' | 'never';

const MINUS = '−'; // proper minus sign, not a hyphen

function groupThousands(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatNaira(amount: number, opts: { kobo?: KoboMode; symbol?: boolean } = {}): string {
  const { kobo = 'auto', symbol = true } = opts;
  if (!Number.isFinite(amount)) return symbol ? '₦0' : '0';

  const negative = amount < 0;
  const totalKobo = Math.round(Math.abs(amount) * 100);
  const whole = Math.floor(totalKobo / 100);
  const part = totalKobo % 100;

  const showKobo = kobo === 'always' || (kobo === 'auto' && part !== 0);
  const text = groupThousands(String(whole)) + (showKobo ? '.' + String(part).padStart(2, '0') : '');

  return (negative ? MINUS : '') + (symbol ? '₦' : '') + text;
}

/** What a screen reader should say: "4,500 naira" rather than "N 4 5 0 0". */
export function nairaForSpeech(amount: number): string {
  const negative = amount < 0;
  const text = formatNaira(Math.abs(amount), { symbol: false });
  return `${negative ? 'minus ' : ''}${text} naira`;
}

export function koboToNaira(kobo: number): number {
  return kobo / 100;
}

/** App money is whole kobo; this formats it as naira: 1250000 → "₦12,500". */
export const formatKobo = (kobo: number, opts?: Parameters<typeof formatNaira>[1]) => formatNaira(kobo / 100, opts);

/** Screen-reader words for a kobo amount: 450000 → "4,500 naira". */
export const speakKobo = (kobo: number) => nairaForSpeech(kobo / 100);
