/** "3 for ₦100": an optional price for a few pieces together, typed by the shop. Used on Add stock and Edit product. */
import { Text, View } from 'react-native';

import { NairaInput, QuantityStepper, StatusCard } from '@/components/ui';
import type { Kobo } from '@/domain';
import { formatKobo } from '@/lib/naira';

export function GroupPrice({
  size,
  price,
  costPiece,
  onSize,
  onPrice,
}: {
  size: number;
  /** Null or 0: this product isn't sold in groups. */
  price: Kobo | null;
  /** What one piece cost, only for people who may see it. */
  costPiece?: Kobo | null;
  onSize: (n: number) => void;
  onPrice: (p: Kobo | null) => void;
}) {
  const cost = (costPiece ?? 0) * size;
  return (
    <View className="gap-2">
      <Text className="font-label text-label text-ink">Do you sell a few together, like 3 for one price? (optional)</Text>
      <QuantityStepper value={size} onChange={onSize} min={2} label="How many together" />
      <NairaInput
        label={`You sell ${size} together for`}
        helper="Any price you like. Leave it empty if you don't sell it this way."
        value={price}
        onChange={onPrice}
        placeholder="0"
      />
      {price && cost && price < cost ? (
        <StatusCard tone="red" title={`${size} together cost you ${formatKobo(cost)}`} message={`At ${formatKobo(price)} you would lose ${formatKobo(cost - price)} each time.`} />
      ) : null}
    </View>
  );
}
