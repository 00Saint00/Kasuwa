/**
 * Kasuwa design tokens — taken from the Kasuwa style sheet (designs/01-kasuwa-style-sheet.webp).
 *
 * This is the ONE place colours, type, spacing and radius are defined. It is plain CommonJS so that
 * tailwind.config.js can require it; TypeScript code imports it through `src/theme/index.ts`.
 *
 * Contrast (WCAG AA, checked 28 Nov 2026):
 *   white on green 5.43 · green on paper 4.97 · ink on amber 8.28 (white on amber FAILS at 2.07 — never use it)
 *   amber.ink on amber.tint 6.35 · red on white 6.54 · red on red.tint 5.47 · green.ink on green.tint 5.81
 *   ink.muted on paper 6.54 · ink.muted on grey.tint 5.86 · ink on paper 15.73
 */

const colors = {
  transparent: 'transparent',
  white: '#FFFFFF',

  /** Trading-day green — primary actions, "matches" status. */
  green: {
    DEFAULT: '#0B7A3E',
    pressed: '#075C2E',
    tint: '#E4F2E8',
    ink: '#0B6A36', // green words on green.tint
    line: '#B9DCC5',
  },
  /** Market amber — "check this" status, staff Record sale. Text on amber is always ink, never white. */
  amber: {
    DEFAULT: '#F5A300',
    pressed: '#DB9100',
    tint: '#FFF1CC',
    ink: '#7A4F00', // amber words on amber.tint or paper
    line: '#F0D28A',
  },
  /** Red — "money missing", out of stock, destructive actions. */
  red: {
    DEFAULT: '#B3261E',
    pressed: '#8F1E18',
    tint: '#FCE6E3',
    ink: '#B3261E',
    line: '#F2C2BC',
  },
  /** Neutral status — "No sales today". Calm, never a warning. */
  grey: {
    DEFAULT: '#8A8170',
    tint: '#EFE8DA',
    ink: '#5E574A',
    line: '#DDD3C1',
  },
  /** Text. */
  ink: {
    DEFAULT: '#1E1B14',
    muted: '#5E574A',
    disabled: '#A39A88',
  },
  /** Surfaces. */
  paper: {
    DEFAULT: '#FCF4E6', // warm page background
    sunk: '#F4EAD6', // pressed rows, skeletons, disabled fills
    card: '#FFFFFF',
    line: '#EADFCB', // 1dp warm card border
  },
};

/**
 * Font families. On Android a custom font cannot be bolded with fontWeight, so each weight is its own family.
 * Loaded in src/app/_layout.tsx from @expo-google-fonts (bundled in the app, no network needed).
 */
const fontFamily = {
  display: ['Baloo2_700Bold'], // numbers and headings
  body: ['Nunito_400Regular'],
  'body-semibold': ['Nunito_600SemiBold'],
  'body-bold': ['Nunito_700Bold'],
  label: ['Nunito_800ExtraBold'], // button and field labels
};

/** Type scale [size, { lineHeight }] in sp. Body never goes below 16. */
const fontSize = {
  display: ['34px', { lineHeight: '42px' }], // key money figures — Baloo 2 Bold
  title: ['24px', { lineHeight: '32px' }], // screen titles, tile figures — Baloo 2 Bold
  heading: ['20px', { lineHeight: '28px' }], // card and section headings
  body: ['17px', { lineHeight: '24px' }], // Nunito
  label: ['16px', { lineHeight: '22px' }], // Nunito ExtraBold
  small: ['16px', { lineHeight: '22px' }], // helper text — still 16 for older eyes
  caption: ['14px', { lineHeight: '18px' }], // ONLY tab-bar labels, always paired with an icon
};

/** Spacing on a 4dp grid, plus named layout values. Tailwind's numeric scale (p-4 = 16) stays available. */
const spacing = {
  gutter: '16px', // screen side padding
  card: '14px', // card inner padding
  tap: '48px', // minimum tap target
  button: '56px', // standard button height
  'button-lg': '72px', // the big Record sale button
};

const borderRadius = {
  none: '0px',
  sm: '10px',
  field: '14px',
  button: '16px',
  card: '18px',
  sheet: '24px',
  full: '9999px', // chips, pills, steppers
};

const borderWidth = {
  DEFAULT: '1px',
  0: '0px',
  1: '1px',
  2: '2px', // secondary buttons, focused fields
};

module.exports = { colors, fontFamily, fontSize, spacing, borderRadius, borderWidth };
