/**
 * Money in the rules is always whole KOBO (₦1 = 100 kobo), as a plain integer.
 * Integers add up exactly; decimals of naira don't (0.1 + 0.2 !== 0.3). Screens convert to ₦ only for display.
 */
export type Kobo = number;

export const naira = (amount: number): Kobo => Math.round(amount * 100);

export const toNaira = (kobo: Kobo): number => kobo / 100;

/** Sum a list of kobo amounts. */
export const sum = (values: readonly Kobo[]): Kobo => values.reduce((a, b) => a + b, 0);

/** Round a kobo value that came out of a division back to a whole kobo. */
export const roundKobo = (value: number): Kobo => Math.round(value);

/** Round DOWN to a tidy price step, e.g. ₦365.21 → ₦360 with a ₦10 step. */
export const floorToStep = (value: Kobo, step: Kobo): Kobo => Math.floor(value / step) * step;
