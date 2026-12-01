/**
 * The shop store. TODAY it holds sample data in memory (resets when the app reloads), so every screen
 * can be built and tried. LATER the same functions read and write the offline database and sync to Supabase.
 */
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

import {
  checkPayments,
  checkSaleEdit,
  weightedAverageCost,
  saleTotal,
  stockBack,
  type Kobo,
  type Payment,
  type PriceChangeReason,
  type SaleEditReason,
  type VoidRequestReason,
} from '@/domain';

import { createSampleShop } from './sample';
import type { CartLine, Expense, ExpenseCategory, Handover, Sale, SaleLineRecord, ShopData } from './types';

type ShopStore = {
  data: ShopData;
  cart: CartLine[];
  addToCart: (itemId: string) => void;
  setCartQty: (itemId: string, qty: number) => void;
  setCartPrice: (itemId: string, unitPrice: Kobo, reason?: PriceChangeReason) => void;
  clearCart: () => void;
  /** Saves the cart as a sale: stock goes down straight away. Returns the new sale. */
  recordSale: (staffId: string, payments: Payment[]) => Sale;
  voidSale: (saleId: string, reason: string) => void;
  /** Fix a recorded sale. Stock moves by the difference; the old version is kept for the owner. */
  editSale: (saleId: string, lines: SaleLineRecord[], payments: Payment[], byId: string, reason: SaleEditReason) => void;
  /** A salesperson asks the owner to void a sale. Nothing changes until the owner voids it. */
  requestVoid: (saleId: string, byId: string, reason: VoidRequestReason) => void;
  /** The owner says no to a void request: the sale stays as it is. */
  declineVoidRequest: (saleId: string) => void;
  /** End of day: covers today's sales not yet handed over. Those sales lock for the salesperson. */
  sendHandover: (staffId: string, cash: Kobo, transfer: Kobo, note?: string) => Handover;
  /** The owner accepts or flags a handover, with an optional note. */
  decideHandover: (id: string, decision: 'accepted' | 'flagged', ownerNote?: string) => void;
  /**
   * Stock arrived: pieces go on the shelf, the buying price becomes the weighted average, and the money spent
   * is recorded. A new selling price (if any) goes into the price history with the reason.
   */
  addStock: (input: { itemId: string; pieces: number; totalCost: Kobo; sellingPrice: Kobo; byId: string; why?: string }) => void;
  addExpense: (input: { amount: Kobo; category: ExpenseCategory; note?: string; at: Date }) => Expense;
};

const StoreContext = createContext<ShopStore | null>(null);

export function ShopStoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<ShopData>(() => createSampleShop(new Date()));
  const [cart, setCart] = useState<CartLine[]>([]);

  const addToCart = useCallback(
    (itemId: string) => {
      setCart((c) => {
        const existing = c.find((l) => l.itemId === itemId);
        if (existing) return c.map((l) => (l.itemId === itemId ? { ...l, qty: l.qty + 1 } : l));
        const item = data.items.find((i) => i.id === itemId);
        return item ? [...c, { itemId, qty: 1, unitPrice: item.sellingPrice }] : c;
      });
    },
    [data.items],
  );

  const setCartQty = useCallback((itemId: string, qty: number) => {
    setCart((c) => (qty <= 0 ? c.filter((l) => l.itemId !== itemId) : c.map((l) => (l.itemId === itemId ? { ...l, qty } : l))));
  }, []);

  const setCartPrice = useCallback((itemId: string, unitPrice: Kobo, reason?: PriceChangeReason) => {
    setCart((c) => c.map((l) => (l.itemId === itemId ? { ...l, unitPrice, priceChangeReason: reason } : l)));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const recordSale = useCallback(
    (staffId: string, payments: Payment[]): Sale => {
      const total = saleTotal(cart);
      if (!checkPayments(total, payments).ok) throw new Error('Payments must add up to the sale total');

      const sale: Sale = {
        id: `sale-${Date.now()}`,
        at: new Date(),
        staffId,
        lines: cart.map((l) => {
          const item = data.items.find((i) => i.id === l.itemId)!;
          // Selling price AND buying price are saved on the line at the moment of sale.
          return {
            itemId: l.itemId,
            qty: l.qty,
            listPrice: item.sellingPrice,
            unitPrice: l.unitPrice,
            unitCost: item.avgCost,
            priceChangeReason: l.unitPrice !== item.sellingPrice ? l.priceChangeReason : undefined,
          };
        }),
        payments,
        voided: false,
        synced: false,
      };

      setData((d) => ({
        ...d,
        sales: [...d.sales, sale],
        items: d.items.map((i) => {
          const sold = sale.lines.filter((l) => l.itemId === i.id).reduce((t, l) => t + l.qty, 0);
          return sold ? { ...i, pieces: i.pieces - sold } : i;
        }),
      }));
      setCart([]);
      return sale;
    },
    [cart, data.items],
  );

  const voidSale = useCallback((saleId: string, reason: string) => {
    setData((d) => {
      const sale = d.sales.find((s) => s.id === saleId);
      if (!sale || sale.voided) return d;
      return {
        ...d,
        sales: d.sales.map((s) => (s.id === saleId ? { ...s, voided: true, voidReason: reason } : s)),
        // Voiding puts the pieces back on the shelf.
        items: d.items.map((i) => {
          const back = sale.lines.filter((l) => l.itemId === i.id).reduce((t, l) => t + l.qty, 0);
          return back ? { ...i, pieces: i.pieces + back } : i;
        }),
      };
    });
  }, []);

  const editSale = useCallback(
    (saleId: string, lines: SaleLineRecord[], payments: Payment[], byId: string, reason: SaleEditReason) => {
      setData((d) => {
        const sale = d.sales.find((s) => s.id === saleId);
        if (!sale || sale.voided) return d;
        // The screen only offers Save when the fix passes; refuse anything else quietly.
        if (!checkSaleEdit(sale, { lines, payments }, reason).ok) return d;
        const back = stockBack(sale.lines, lines);
        const edit = { at: new Date(), byId, reason, before: { lines: sale.lines, payments: sale.payments } };
        return {
          ...d,
          sales: d.sales.map((s) =>
            s.id === saleId ? { ...s, lines, payments, synced: false, edits: [...(s.edits ?? []), edit] } : s,
          ),
          items: d.items.map((i) => (back[i.id] ? { ...i, pieces: i.pieces + back[i.id] } : i)),
        };
      });
    },
    [],
  );

  const requestVoid = useCallback((saleId: string, byId: string, reason: VoidRequestReason) => {
    setData((d) => ({
      ...d,
      sales: d.sales.map((s) => (s.id === saleId && !s.voided ? { ...s, voidRequest: { at: new Date(), byId, reason } } : s)),
    }));
  }, []);

  const declineVoidRequest = useCallback((saleId: string) => {
    setData((d) => ({
      ...d,
      sales: d.sales.map((s) => (s.id === saleId ? { ...s, voidRequest: undefined } : s)),
    }));
  }, []);

  const sendHandover = useCallback(
    (staffId: string, cash: Kobo, transfer: Kobo, note?: string): Handover => {
      const at = new Date();
      const today = new Date(at.getFullYear(), at.getMonth(), at.getDate());
      const last = data.handovers
        .filter((h) => h.staffId === staffId && h.at >= today)
        .sort((a, b) => b.at.getTime() - a.at.getTime())[0];
      const handover: Handover = {
        id: `handover-${staffId}-${at.getTime()}`,
        staffId,
        from: last ? new Date(last.at.getTime() + 1) : today,
        at,
        cash,
        transfer,
        note: note?.trim() || undefined,
        decision: 'waiting',
      };
      setData((d) => ({ ...d, handovers: [...d.handovers, handover] }));
      return handover;
    },
    [data.handovers],
  );

  const decideHandover = useCallback((id: string, decision: 'accepted' | 'flagged', ownerNote?: string) => {
    setData((d) => ({
      ...d,
      handovers: d.handovers.map((h) => (h.id === id ? { ...h, decision, ownerNote: ownerNote?.trim() || h.ownerNote } : h)),
    }));
  }, []);

  const addStock = useCallback(
    (input: { itemId: string; pieces: number; totalCost: Kobo; sellingPrice: Kobo; byId: string; why?: string }) => {
      const at = new Date();
      setData((d) => {
        const item = d.items.find((i) => i.id === input.itemId);
        if (!item || input.pieces <= 0 || input.totalCost < 0) return d;
        const priceChanged = input.sellingPrice !== item.sellingPrice;
        return {
          ...d,
          batches: [
            ...d.batches,
            { id: `batch-${item.id}-${at.getTime()}`, itemId: item.id, pieces: input.pieces, totalCost: input.totalCost, at, byId: input.byId },
          ],
          items: d.items.map((i) =>
            i.id === item.id
              ? {
                  ...i,
                  pieces: i.pieces + input.pieces,
                  avgCost: weightedAverageCost(i, { pieces: input.pieces, totalCost: input.totalCost }),
                  lastCost: Math.round(input.totalCost / input.pieces),
                  sellingPrice: input.sellingPrice,
                }
              : i,
          ),
          priceChanges: priceChanged
            ? [
                ...d.priceChanges,
                { id: `price-${item.id}-${at.getTime()}`, itemId: item.id, at, byId: input.byId, from: item.sellingPrice, to: input.sellingPrice, why: input.why },
              ]
            : d.priceChanges,
        };
      });
    },
    [],
  );

  const addExpense = useCallback((input: { amount: Kobo; category: ExpenseCategory; note?: string; at: Date }): Expense => {
    const expense: Expense = { id: `exp-${Date.now()}`, amount: input.amount, category: input.category, note: input.note?.trim() || undefined, at: input.at };
    setData((d) => ({ ...d, expenses: [...d.expenses, expense] }));
    return expense;
  }, []);

  const value = useMemo<ShopStore>(
    () => ({
      data,
      cart,
      addToCart,
      setCartQty,
      setCartPrice,
      clearCart,
      recordSale,
      voidSale,
      editSale,
      requestVoid,
      declineVoidRequest,
      sendHandover,
      decideHandover,
      addStock,
      addExpense,
    }),
    [
      data,
      cart,
      addToCart,
      setCartQty,
      setCartPrice,
      clearCart,
      recordSale,
      voidSale,
      editSale,
      requestVoid,
      declineVoidRequest,
      sendHandover,
      decideHandover,
      addStock,
      addExpense,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useShop(): ShopStore {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useShop must be used inside <ShopStoreProvider>');
  return s;
}

/** "Now" for figures. Fixed while a screen is open so totals don't jump about. */
export function useNow(): Date {
  const [now] = useState(() => new Date());
  return now;
}
