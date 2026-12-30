/**
 * Ṣówóná's money and stock rules. Pure functions, no database, no network — they run on the phone,
 * so everything works offline, and they are covered by tests (`npm test`).
 *
 * All money is whole KOBO. Convert with `naira()` on the way in and `toNaira()` for display.
 */
export * from './handover.ts';
export * from './money.ts';
export * from './profit.ts';
export * from './sale.ts';
export * from './stock.ts';
export * from './stockCheck.ts';
export * from './saleEdit.ts';
export * from './credit.ts';
export * from './names.ts';
export * from './product.ts';
export * from './sellers.ts';
export * from './staff.ts';
export * from './stockCount.ts';
export * from './login.ts';
export * from './lock.ts';
export * from './stockHistory.ts';
