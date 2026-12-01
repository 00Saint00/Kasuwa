/**
 * The shop store. TODAY it holds sample data in memory (resets when the app reloads), so every screen
 * can be built and tried. LATER the same functions read and write the offline database and sync to Supabase.
 */
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

import { checkPayments, saleTotal, type Kobo, type Payment, type PriceChangeReason } from '@/domain';

import { createSampleShop } from './sample';
import type { CartLine, Sale, ShopData } from './types';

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

  const value = useMemo<ShopStore>(
    () => ({ data, cart, addToCart, setCartQty, setCartPrice, clearCart, recordSale, voidSale }),
    [data, cart, addToCart, setCartQty, setCartPrice, clearCart, recordSale, voidSale],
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
