const { colors, fontFamily, fontSize, spacing, borderRadius, borderWidth } = require('./src/theme/tokens');

/**
 * Kasuwa replaces Tailwind's default colours, fonts, type scale and radii with its own tokens,
 * so `bg-blue-500` or `text-xl` simply don't exist — only the design system does.
 *
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  // Light theme first. 'class' (not 'media') so dark mode never switches on by itself, and so NativeWind on web
  // doesn't throw when something changes the <html> class.
  darkMode: 'class',
  theme: {
    colors,
    fontFamily,
    fontSize,
    borderRadius,
    borderWidth,
    extend: {
      spacing,
      minHeight: { tap: spacing.tap, button: spacing.button, 'button-lg': spacing['button-lg'] },
      minWidth: { tap: spacing.tap },
    },
  },
  plugins: [],
};
