import Feather from '@expo/vector-icons/Feather';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

/**
 * One icon component with Ṣówóná's own names, so screens never depend on a particular icon set.
 * Mostly Feather (closest to the designs); a few shop-specific glyphs come from Material Community.
 * Icons are decorative by default — the words next to them carry the meaning.
 */
const MAP = {
  home: ['feather', 'home'],
  stock: ['mci', 'package-variant-closed'],
  sales: ['mci', 'cash'],
  staff: ['feather', 'users'],
  more: ['feather', 'menu'],
  today: ['feather', 'sun'],
  'end-of-day': ['mci', 'hand-coin-outline'],
  plus: ['feather', 'plus'],
  check: ['feather', 'check'],
  'chevron-down': ['feather', 'chevron-down'],
  'chevron-up': ['feather', 'chevron-up'],
  list: ['feather', 'list'],
  grid: ['feather', 'grid'],
  search: ['feather', 'search'],
  eye: ['feather', 'eye'],
  'eye-off': ['feather', 'eye-off'],
  x: ['feather', 'x'],
  minus: ['feather', 'minus'],
  'arrow-right': ['feather', 'arrow-right'],
  'arrow-left': ['feather', 'arrow-left'],
  'chevron-right': ['feather', 'chevron-right'],
  'chevron-left': ['feather', 'chevron-left'],
  calendar: ['feather', 'calendar'],
  cart: ['feather', 'shopping-cart'],
  bell: ['feather', 'bell'],
  lock: ['feather', 'lock'],
  key: ['feather', 'key'],
  'wifi-off': ['feather', 'wifi-off'],
  tag: ['feather', 'tag'],
  receipt: ['mci', 'receipt-text-outline'],
  'check-circle': ['feather', 'check-circle'],
  'alert-triangle': ['feather', 'alert-triangle'],
  'alert-circle': ['feather', 'alert-circle'],
  'minus-circle': ['feather', 'minus-circle'],
  info: ['feather', 'info'],
  edit: ['feather', 'edit-2'],
  settings: ['feather', 'settings'],
  chart: ['feather', 'bar-chart-2'],
  clipboard: ['feather', 'clipboard'],
  'user-plus': ['feather', 'user-plus'],
  'user-x': ['feather', 'user-x'],
  share: ['feather', 'share-2'],
  phone: ['feather', 'phone'],
  repeat: ['feather', 'repeat'],
  fingerprint: ['mci', 'fingerprint'],
  face: ['mci', 'face-recognition'],
  backspace: ['mci', 'backspace-outline'],
} as const;

export type IconName = keyof typeof MAP;

type Props = {
  name: IconName;
  size?: number;
  color: string;
};

export function Icon({ name, size = 22, color }: Props) {
  const [set, glyph] = MAP[name];
  const common = { size, color, accessible: false, importantForAccessibility: 'no' as const };
  return set === 'feather' ? (
    <Feather name={glyph as React.ComponentProps<typeof Feather>['name']} {...common} />
  ) : (
    <MaterialCommunityIcons
      name={glyph as React.ComponentProps<typeof MaterialCommunityIcons>['name']}
      {...common}
    />
  );
}
