/** Plain words for stored codes. */
import type { PriceChangeReason } from '@/domain';

export const PRICE_REASONS = [
  { value: 'bargained', label: 'Bargained' },
  { value: 'regular-customer', label: 'Regular customer' },
  { value: 'bought-many', label: 'Bought many' },
  { value: 'damaged-item', label: 'Damaged item' },
  { value: 'other', label: 'Other' },
] as const satisfies readonly { value: PriceChangeReason; label: string }[];

export const reasonLabel = (r?: PriceChangeReason) => PRICE_REASONS.find((x) => x.value === r)?.label;
