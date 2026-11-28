import { Pressable, Text, View } from 'react-native';

import { nairaForSpeech } from '@/lib/naira';

import { NairaText } from './NairaText';

type Props = {
  label: string;
  /** A naira figure. Use `value` instead for counts like "128". */
  amount?: number;
  value?: string;
  /** Solid green tile — the one figure that leads (e.g. today's Money made). */
  highlight?: boolean;
  /** Small line under the figure, e.g. "28 selling days". */
  hint?: string;
  /** "lg" for the top row of Home, "sm" for the denser three-across row. */
  size?: 'lg' | 'sm';
  /** When set, the tile opens the figure's breakdown. */
  onPress?: () => void;
  className?: string;
};

export function StatTile({ label, amount, value, highlight = false, hint, size = 'lg', onPress, className = '' }: Props) {
  const box = highlight ? 'bg-green border border-green' : 'bg-paper-card border border-paper-line';
  const labelColour = highlight ? 'text-white' : 'text-ink-muted';
  const figureSize = size === 'lg' ? 'title' : 'heading';

  const spoken = `${label}, ${amount !== undefined ? nairaForSpeech(amount) : (value ?? '')}${hint ? `. ${hint}` : ''}`;

  const content = (
    <>
      <Text className={`font-body-semibold text-small ${labelColour}`} numberOfLines={2}>
        {label}
      </Text>
      {amount !== undefined ? (
        <NairaText amount={amount} size={figureSize} tone={highlight ? 'white' : 'ink'} className="mt-1" />
      ) : (
        <Text
          className={`mt-1 font-display ${size === 'lg' ? 'text-title' : 'text-heading'} ${highlight ? 'text-white' : 'text-ink'}`}
          numberOfLines={1}>
          {value}
        </Text>
      )}
      {hint ? (
        <Text className={`font-body text-small ${labelColour}`} numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </>
  );

  const shape = `flex-1 rounded-card p-card min-h-tap ${box} ${className}`;

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={spoken} className={shape}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint="Opens the breakdown"
      onPress={onPress}
      className={`${shape} ${highlight ? 'active:bg-green-pressed' : 'active:bg-paper-sunk'}`}>
      {content}
    </Pressable>
  );
}
