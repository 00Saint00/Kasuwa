import { Text, type TextProps } from 'react-native';

import { formatKobo, speakKobo, type KoboMode } from '@/lib/naira';

export type NairaSize = 'display' | 'title' | 'heading' | 'body' | 'label';
export type NairaTone = 'ink' | 'muted' | 'green' | 'amber' | 'red' | 'white';

const SIZE: Record<NairaSize, string> = {
  display: 'font-display text-display',
  title: 'font-display text-title',
  heading: 'font-display text-heading',
  body: 'font-body-bold text-body',
  label: 'font-label text-label',
};

const TONE: Record<NairaTone, string> = {
  ink: 'text-ink',
  muted: 'text-ink-muted',
  green: 'text-green-ink',
  amber: 'text-amber-ink',
  red: 'text-red-ink',
  white: 'text-white',
};

type Props = Omit<TextProps, 'children'> & {
  /** Whole kobo, like all money in the app (₦1 = 100). */
  amount: number;
  size?: NairaSize;
  tone?: NairaTone;
  kobo?: KoboMode;
  className?: string;
};

/** A naira amount, formatted ₦12,500, that a screen reader says as "12,500 naira". */
export function NairaText({ amount, size = 'body', tone = 'ink', kobo, className = '', ...rest }: Props) {
  return (
    <Text
      accessibilityLabel={speakKobo(amount)}
      className={`${SIZE[size]} ${TONE[tone]} ${className}`}
      // Money must never be clipped or wrapped mid-number; it shrinks a little on 320dp phones instead.
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.75}
      {...rest}>
      {formatKobo(amount, { kobo })}
    </Text>
  );
}
