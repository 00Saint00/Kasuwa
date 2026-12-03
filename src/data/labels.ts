/** Plain words for stored codes. */
import type { DifferenceReason, PackWord, PriceChangeReason, SaleEditReason, VoidRequestReason } from '@/domain';

export const PRICE_REASONS = [
  { value: 'bargained', label: 'Bargained' },
  { value: 'regular-customer', label: 'Regular customer' },
  { value: 'bought-many', label: 'Bought many' },
  { value: 'damaged-item', label: 'Damaged item' },
  { value: 'other', label: 'Other' },
] as const satisfies readonly { value: PriceChangeReason; label: string }[];

export const reasonLabel = (r?: PriceChangeReason) => PRICE_REASONS.find((x) => x.value === r)?.label;

export const EDIT_REASONS = [
  { value: 'wrong-quantity', label: 'Wrong quantity' },
  { value: 'wrong-price', label: 'Wrong price' },
  { value: 'wrong-payment', label: 'Wrong payment' },
  { value: 'customer-returned', label: 'Customer returned some' },
  { value: 'other', label: 'Other' },
] as const satisfies readonly { value: SaleEditReason; label: string }[];

export const editReasonLabel = (r?: SaleEditReason) => EDIT_REASONS.find((x) => x.value === r)?.label;

export const VOID_REASONS = [
  { value: 'recorded-twice', label: 'Recorded twice' },
  { value: 'customer-changed-mind', label: 'Customer changed their mind' },
  { value: 'wrong-sale', label: 'Wrong sale' },
  { value: 'other', label: 'Other' },
] as const satisfies readonly { value: VoidRequestReason; label: string }[];

export const voidReasonLabel = (r?: VoidRequestReason) => VOID_REASONS.find((x) => x.value === r)?.label;

export const DIFFERENCE_REASON_LABELS = [
  { value: 'damaged', label: 'Damaged' },
  { value: 'expired', label: 'Expired' },
  { value: 'missing', label: 'Missing' },
  { value: 'wrong-count', label: 'Wrong count before' },
] as const satisfies readonly { value: DifferenceReason; label: string }[];

export const differenceReasonLabel = (r?: DifferenceReason) => DIFFERENCE_REASON_LABELS.find((x) => x.value === r)?.label;

export const PACK_WORD_OPTIONS = [
  { value: 'carton', label: 'Carton' },
  { value: 'pack', label: 'Pack' },
  { value: 'crate', label: 'Crate' },
  { value: 'bag', label: 'Bag' },
  { value: 'piece', label: 'Single piece' },
] as const satisfies readonly { value: PackWord; label: string }[];
