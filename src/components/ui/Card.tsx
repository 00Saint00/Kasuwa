import { Text, View, type ViewProps } from 'react-native';

type Props = ViewProps & {
  title?: string;
  /** Small text at the right of the title row, e.g. "3 items". */
  aside?: string;
  className?: string;
};

/** White card, 1dp warm border, 18dp corners, 14dp padding, no shadow — from the style sheet. */
export function Card({ title, aside, className = '', children, ...rest }: Props) {
  return (
    <View className={`gap-3 rounded-card border border-paper-line bg-paper-card p-card ${className}`} {...rest}>
      {title ? (
        <View className="flex-row items-baseline justify-between gap-2">
          <Text accessibilityRole="header" className="flex-1 font-label text-label text-ink">
            {title}
          </Text>
          {aside ? <Text className="font-body text-small text-ink-muted">{aside}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}
