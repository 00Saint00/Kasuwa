import { Pressable, Text, View } from 'react-native';

import { colors, type Tone } from '@/theme';

import { Icon, type IconName } from './Icon';

/**
 * Status in Kasuwa is never colour alone: every tone has its own icon AND the words say what happened.
 *   green = matches · amber = check this · red = money missing / out · grey = neutral ("No sales today")
 */
const TONE: Record<Tone, { box: string; title: string; icon: IconName; iconColour: string; role: string }> = {
  green: { box: 'bg-green-tint border-green-line', title: 'text-green-ink', icon: 'check-circle', iconColour: colors.green.ink, role: 'Matches' },
  amber: { box: 'bg-amber-tint border-amber-line', title: 'text-amber-ink', icon: 'alert-triangle', iconColour: colors.amber.ink, role: 'Check this' },
  red: { box: 'bg-red-tint border-red-line', title: 'text-red-ink', icon: 'alert-circle', iconColour: colors.red.ink, role: 'Needs attention' },
  grey: { box: 'bg-grey-tint border-grey-line', title: 'text-grey-ink', icon: 'minus-circle', iconColour: colors.grey.ink, role: 'For information' },
};

type Props = {
  tone: Tone;
  /** The words — required, because colour never works alone. */
  title: string;
  message?: string;
  /** Override the tone's default icon only when a more specific one helps (e.g. "lock", "wifi-off"). */
  icon?: IconName;
  /** Makes the whole card tappable, with a chevron, e.g. to open the handover. */
  onPress?: () => void;
  className?: string;
};

export function StatusCard({ tone, title, message, icon, onPress, className = '' }: Props) {
  const t = TONE[tone];
  const spoken = `${t.role}. ${title}${message ? `. ${message}` : ''}`;

  const body = (
    <>
      <View className="pt-0.5">
        <Icon name={icon ?? t.icon} size={22} color={t.iconColour} />
      </View>
      <View className="flex-1">
        <Text className={`font-label text-label ${t.title}`}>{title}</Text>
        {message ? <Text className="mt-0.5 font-body text-small text-ink">{message}</Text> : null}
      </View>
      {onPress ? <Icon name="chevron-right" size={22} color={colors.ink.muted} /> : null}
    </>
  );

  const shape = `flex-row items-start gap-3 rounded-card border p-card min-h-tap ${t.box} ${className}`;

  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={spoken} onPress={onPress} className={`${shape} active:opacity-80`}>
        {body}
      </Pressable>
    );
  }

  return (
    <View
      accessible
      accessibilityLabel={spoken}
      // Red cards are announced straight away by TalkBack.
      accessibilityLiveRegion={tone === 'red' ? 'polite' : 'none'}
      className={shape}>
      {body}
    </View>
  );
}
