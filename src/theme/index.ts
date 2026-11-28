/**
 * Typed access to the Kasuwa tokens for the few places that need raw values (icon colours, placeholder
 * colours, native props that don't take a className). Everywhere else, use NativeWind classes.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tokens = require('./tokens') as KasuwaTokens;

type Swatch = { DEFAULT: string; pressed?: string; tint: string; ink: string; line: string };

export type KasuwaTokens = {
  colors: {
    transparent: string;
    white: string;
    green: Required<Swatch>;
    amber: Required<Swatch>;
    red: Required<Swatch>;
    grey: Swatch;
    ink: { DEFAULT: string; muted: string; disabled: string };
    paper: { DEFAULT: string; sunk: string; card: string; line: string };
  };
  fontFamily: Record<'display' | 'body' | 'body-semibold' | 'body-bold' | 'label', string[]>;
  fontSize: Record<string, [string, { lineHeight: string }]>;
  spacing: Record<string, string>;
  borderRadius: Record<string, string>;
  borderWidth: Record<string, string>;
};

export const colors = tokens.colors;

/** The four status tones. Colour never works alone: every tone has an icon and words. */
export type Tone = 'green' | 'amber' | 'red' | 'grey';

export { tokens };
