/**
 * The shop store. TODAY it holds sample data in memory (resets when the app reloads), so every screen
 * can be built and tried. LATER the same functions read and write the offline database and sync to Supabase.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useEffect,
  useState,
} from "react";

import {
  checkPayments,
  checkSaleEdit,
  checkStaff,
  isCountLocked,
  lineCount,
  GROUP_WORD,
  groupSingles,
  lineKey,
  ownersPriceFor,
  packName,
  linePriceChanged,
  withCount,
  withPrice,
  normalisePhone,
  needsCustomer,
  normaliseName,
  OTHER_FAMILY,
  sameName,
  type DifferenceReason,
  type MoneyInMethod,
  type PackWord,
  saleTotal,
  type Kobo,
  type Payment,
  type PriceChangeReason,
  type SaleEditReason,
  type VoidRequestReason,
} from "@/domain";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { loadText, saveText } from "./persist";
import { withOpening, withStock } from "./stock";
import type { SyncWho } from "./sync";
import { useShopSync, type SyncStatus } from "./useShopSync";
import type {
  CartLine,
  Customer,
  DebtPayment,
  Expense,
  ExpenseCategory,
  Handover,
  Item,
  Person,
  PriceChange,
  Sale,
  Shop,
  SaleLineRecord,
  ShopData,
  StaffCount,
  StaffCountList,
  StockCheckDraft,
  SaleChangeRequest,
} from "./types";

/** Where the shop is kept on the phone. */

/** Where a product goes when no family is chosen. */
const OTHER_FAMILY_ID = "family-other";

export type SoldBy = 'piece' | 'pack' | 'group';

type ShopStore = {
  data: ShopData;
  /** Sending and fetching with Supabase. 'off' in the demo. */
  syncStatus: SyncStatus;
  cart: CartLine[];
  /** One more piece, whole carton, or group ("3 for ₦100"). They are separate lines in the cart. */
  addToCart: (itemId: string, by?: SoldBy) => void;
  /** `key` is lineKey(line); `count` is cartons or pieces, whichever the line is sold by. */
  setCartQty: (key: string, count: number) => void;
  setCartPrice: (
    itemId: string,
    unitPrice: Kobo,
    reason?: PriceChangeReason,
  ) => void;
  /** The seller types "3 for ₦100" for a line of singles, because the owner set no group price. */
  sellAsGroup: (itemId: string, size: number, price: Kobo, reason?: PriceChangeReason) => void;
  clearCart: () => void;
  /** Saves the cart as a sale: stock goes down straight away. Returns the new sale. */
  recordSale: (
    staffId: string,
    payments: Payment[],
    customerId?: string,
  ) => Sale;
  voidSale: (saleId: string, reason: string, byId: string) => void;
  /** Fix a recorded sale. Stock moves by the difference; the old version is kept for the owner. */
  editSale: (
    saleId: string,
    lines: SaleLineRecord[],
    payments: Payment[],
    byId: string,
    reason: SaleEditReason,
    customerId?: string,
  ) => void;
  /** A salesperson asks the owner to void a sale. Nothing changes until the owner voids it. */
  requestVoid: (
    saleId: string,
    byId: string,
    reason: VoidRequestReason,
  ) => void;
  /** The owner says no to a void request: the sale stays as it is. */
  declineVoidRequest: (saleId: string) => void;
  requestSaleChange: (saleId: string, change: Omit<SaleChangeRequest, 'at'>) => void;
  answerSaleChange: (saleId: string, approve: boolean, ownerId: string) => void;
  /** End of day: covers today's sales not yet handed over. Those sales lock for the salesperson. */
  sendHandover: (
    staffId: string,
    cash: Kobo,
    transfer: Kobo,
    note?: string,
    firstCount?: { cash: Kobo; transfer: Kobo },
  ) => Handover;
  /** The owner accepts or flags a handover, with an optional note. */
  decideHandover: (
    id: string,
    decision: "accepted" | "flagged",
    ownerNote?: string,
  ) => void;
  /**
   * Stock arrived: pieces go on the shelf, the buying price becomes the weighted average, and the money spent
   * is recorded. A new selling price (if any) goes into the price history with the reason.
   */
  addStock: (input: {
    itemId: string;
    pieces: number;
    totalCost: Kobo;
    sellingPrice: Kobo;
    /** Price of a whole carton. 0: not sold by the carton. Leave out to keep it as it is. */
    packPrice?: Kobo;
    /** "3 for ₦100". Price 0: not sold in groups. */
    groupSize?: number;
    groupPrice?: Kobo;
    byId: string;
    why?: string;
  }) => void;
  addExpense: (input: {
    amount: Kobo;
    category: ExpenseCategory;
    note?: string;
    at: Date;
  }) => Expense;
  /** A new Pay later customer. Returns the existing one if the same name is already there. */
  addCustomer: (input: {
    name: string;
    phone?: string;
    byId: string;
  }) => Customer;
  /** Payment received from a customer who owes. It goes into today's end of day for whoever took it. */
  receivePayment: (input: {
    customerId: string;
    amount: Kobo;
    method: MoneyInMethod;
    byId: string;
  }) => DebtPayment;
  /** A new product with no stock yet. Prices and quantity come next, on Add stock. Returns the new item. */
  addProduct: (input: NewProduct) => Item;
  /** Change a product's details or prices. A new selling price goes into its price history. */
  updateItem: (itemId: string, changes: ItemChanges, byId: string) => void;
  /** The stock check in progress, if any. */
  stockCheckDraft: StockCheckDraft | null;
  startStockCheck: (itemIds: string[]) => void;
  setStockCount: (itemId: string, counted: number | null) => void;
  /** Throws the count away without changing any stock. */
  cancelStockCheck: () => void;
  /** Save and finish: the records become what was counted, and every difference is kept with its reason. */
  finishStockCheck: (
    byId: string,
    reasons: Record<string, DifferenceReason>,
  ) => void;
  /** Add a new staff member or save changes to one. Returns the person, or null if the details don't pass. */
  saveStaff: (draft: StaffDraft) => Person | null;
  /** Deactivate: they can't get in any more, but their sales and handovers stay in the records. */
  setStaffActive: (id: string, active: boolean) => void;
  updateShop: (settings: ShopSettings) => void;
  /** The owner has looked at her notifications: the bell stops counting them as new. */
  markAlertsSeen: () => void;
  /** What each salesperson is counting right now (their chosen or requested list). */
  staffCountLists: Record<string, StaffCountList>;
  startStaffCount: (personId: string, itemIds: string[], requestId?: string) => void;
  /** Leaves the list. Counts already saved stay with the owner. */
  endStaffCount: (personId: string) => void;
  /**
   * A salesperson saves (or changes) their count of one item. Saved straight away for the owner; stock does
   * not change. Returns false if their count of it is locked (end of day sent, or a new day).
   */
  saveStaffCount: (personId: string, itemId: string, counted: number) => boolean;
  /** The owner asks staff to count these items. */
  requestCount: (itemIds: string[], byId: string) => void;
  closeCountRequest: (id: string) => void;
  /**
   * The owner decides what to do with the counts of one item.
   * accept: stock moves by the chosen count's difference. ignore: records stay, the difference is kept.
   * recount: these counts are set aside and staff are asked to count it again.
   */
  decideCounts: (input: {
    itemId: string;
    decision: "accept" | "ignore" | "recount";
    /** Which count to use when accepting. */
    countId?: string;
    reason?: DifferenceReason;
    byId: string;
  }) => void;
};

export type StaffDraft = {
  /** Leave out to add a new person. */
  id?: string;
  name: string;
  phone: string;
  role: "manager" | "salesperson";
  canSeeMoney: boolean;
};

export type ShopSettings = Pick<
  Shop,
  | "name"
  | "ownerName"
  | "phone"
  | "staffCanChangePrices"
  | "defaultLowStock"
  | "stockCheckReminder"
>;

type NewProduct = {
  familyId: string | null;
  newFamily?: string;
  name: string;
  packWord: PackWord;
  piecesPerPack: number;
  lowStockLevel: number;
};

export type ItemChanges = Partial<
  Pick<Item, 'name' | 'familyId' | 'packWord' | 'piecesPerPack' | 'lowStockLevel' | 'sellingPrice' | 'packPrice' | 'groupSize' | 'groupPrice' | 'avgCost'>
> & {
  /** Why the selling price changed, kept with the price history. */
  why?: string;
};

const StoreContext = createContext<ShopStore | null>(null);

/** The price history entry when a carton price goes from one price to another. Starting or stopping isn't a change. */
function packPriceChange(item: Item, to: Kobo | undefined, at: Date, byId: string, why?: string): PriceChange[] {
  if (!to || !item.packPrice || to === item.packPrice) return [];
  return [
    { id: `price-pack-${item.id}-${at.getTime()}`, itemId: item.id, at, byId, from: item.packPrice, to, packWord: item.packWord, why: why?.trim() || undefined },
  ];
}

/** The same for a group price. 3 for ₦100 becoming 7 for ₦200 is a new offer, not a price change. */
function groupPriceChange(item: Item, size: number | undefined, to: Kobo | undefined, at: Date, byId: string, why?: string): PriceChange[] {
  if (!to || !item.groupPrice || !item.groupSize || to === item.groupPrice || size !== item.groupSize) return [];
  return [
    {
      id: `price-group-${item.id}-${at.getTime()}`,
      itemId: item.id,
      at,
      byId,
      from: item.groupPrice,
      to,
      packWord: packName({ word: GROUP_WORD, size }),
      why: why?.trim() || undefined,
    },
  ];
}

/** How a product is sold by the carton or in a group, or null when the shop has set no price for that. */
function packFor(item: Item, by: 'pack' | 'group') {
  const [word, size, price] = by === 'group' ? [GROUP_WORD, item.groupSize ?? 0, item.groupPrice] : [item.packWord, item.piecesPerPack, item.packPrice];
  return price && size > 0 ? { word, size, listPrice: price, price } : null;
}

/**
 * Make a fix to a sale: new lines and payments, the old ones kept in its history, and stock moved by the
 * difference. Anything the fix rules refuse is ignored (the screens only offer Save when it passes).
 */
function applySaleEdit(d: ShopData, saleId: string, change: SaleChangeRequest, approvedById?: string): ShopData {
  const { lines, payments, byId, reason, customerId } = change;
  const sale = d.sales.find((s) => s.id === saleId);
  if (!sale || sale.voided) return d;
  if (needsCustomer(payments) && !customerId) return d;
  if (!checkSaleEdit(sale, { lines, payments }, reason).ok) return d;
  const edit = { at: new Date(), byId, reason, before: { lines: sale.lines, payments: sale.payments }, approvedById };
  return {
    ...d,
    sales: d.sales.map((s) =>
      s.id === saleId
        ? {
            ...s,
            lines,
            payments,
            customerId: needsCustomer(payments) ? customerId : undefined,
            synced: false,
            edits: [...(s.edits ?? []), edit],
          }
        : s,
    ),
  };
}

/**
 * `saveKey` is where this shop is kept on the phone (one per account, and one for the demo).
 * `fresh` makes the shop when nothing is saved yet: the sample shop for the demo, an empty one for a new account.
 * Give the provider `key={saveKey}` so switching account starts clean.
 */
export function ShopStoreProvider({
  children,
  saveKey,
  fresh,
  sync,
}: {
  children: React.ReactNode;
  saveKey: string;
  fresh: () => ShopData;
  /** Who this phone is in a real shop; leave out for the demo, which never syncs. */
  sync?: SyncWho;
}) {
  // `raw` is what is saved and synced; `data` adds each item's stock, worked out from the history.
  const [raw, setData] = useState<ShopData>(() => withOpening(fresh()));
  const data = useMemo(() => withStock(raw), [raw]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [stockCheckDraft, setStockCheckDraft] =
    useState<StockCheckDraft | null>(null);
  const [staffCountLists, setStaffCountLists] = useState<
    Record<string, StaffCountList>
  >({});

  // Keep the shop on the phone: load it once on opening, then save shortly after every change.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(saveKey)
      .then((text) => {
        const saved = loadText(text, fresh());
        if (saved) {
          setData(withOpening(saved.data));
          setStockCheckDraft(saved.stockCheckDraft);
          setStaffCountLists(saved.staffCountLists);
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
    // Loads once: a different shop remounts the provider (key={saveKey}).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(() => {
      AsyncStorage.setItem(saveKey, saveText({ data: raw, stockCheckDraft, staffCountLists })).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [loaded, saveKey, raw, stockCheckDraft, staffCountLists]);

  const syncStatus = useShopSync({ who: sync, saveKey, loaded, raw, setData });

  const addToCart = useCallback(
    (itemId: string, by: SoldBy = 'piece') => {
      setCart((c) => {
        const item = data.items.find((i) => i.id === itemId);
        if (!item) return c;
        const pack = by === 'piece' ? null : packFor(item, by);
        if (by !== 'piece' && !pack) return c;
        const key = lineKey({ itemId, pack: pack ?? undefined });
        if (c.some((l) => lineKey(l) === key)) return c.map((l) => (lineKey(l) === key ? withCount(l, lineCount(l) + 1) : l));
        if (!pack) return [...c, { itemId, qty: 1, unitPrice: item.sellingPrice }];
        return [...c, { itemId, qty: pack.size, unitPrice: Math.round(pack.price / pack.size), pack }];
      });
    },
    [data.items],
  );

  const setCartQty = useCallback((key: string, count: number) => {
    setCart((c) =>
      count <= 0 ? c.filter((l) => lineKey(l) !== key) : c.map((l) => (lineKey(l) === key ? withCount(l, count) : l)),
    );
  }, []);

  const setCartPrice = useCallback(
    (key: string, price: Kobo, reason?: PriceChangeReason) => {
      setCart((c) => c.map((l) => (lineKey(l) === key ? { ...withPrice(l, price), priceChangeReason: reason } : l)));
    },
    [],
  );

  const sellAsGroup = useCallback(
    (itemId: string, size: number, price: Kobo, reason?: PriceChangeReason) => {
      const item = data.items.find((i) => i.id === itemId);
      if (!item || size < 2 || price <= 0) return;
      setCart((c) => {
        const singles = c.find((l) => lineKey(l) === itemId);
        if (!singles) return c;
        const { group, singlesLeft } = groupSingles(singles, size, price, ownersPriceFor(item, size));
        const same = c.find((l) => lineKey(l) === lineKey(group));
        const line: CartLine = { ...group, qty: group.qty + (same?.qty ?? 0), priceChangeReason: reason };
        return c
          .filter((l) => l !== same)
          .flatMap((l) => (l !== singles ? [l] : singlesLeft ? [line, { ...l, qty: singlesLeft }] : [line]));
      });
    },
    [data.items],
  );

  const clearCart = useCallback(() => setCart([]), []);

  const recordSale = useCallback(
    (staffId: string, payments: Payment[], customerId?: string): Sale => {
      const total = saleTotal(cart);
      if (!checkPayments(total, payments).ok)
        throw new Error("Payments must add up to the sale total");
      if (needsCustomer(payments) && !customerId)
        throw new Error("A Pay later sale needs the customer");

      const sale: Sale = {
        id: `sale-${Date.now()}`,
        at: new Date(),
        staffId,
        lines: cart.map((l) => {
          const item = data.items.find((i) => i.id === l.itemId)!;
          // Selling price AND buying price are saved on the line at the moment of sale.
          const line = {
            itemId: l.itemId,
            qty: l.qty,
            listPrice: l.pack ? Math.round(l.pack.listPrice / l.pack.size) : item.sellingPrice,
            unitPrice: l.unitPrice,
            unitCost: item.avgCost,
            ...(l.pack ? { pack: l.pack } : {}),
          };
          return { ...line, priceChangeReason: linePriceChanged(line) ? l.priceChangeReason : undefined };
        }),
        payments,
        voided: false,
        synced: false,
        customerId: needsCustomer(payments) ? customerId : undefined,
      };

      setData((d) => ({ ...d, sales: [...d.sales, sale] }));
      setCart([]);
      return sale;
    },
    [cart, data.items],
  );

  const voidSale = useCallback((saleId: string, reason: string, byId: string) => {
    setData((d) => {
      const sale = d.sales.find((s) => s.id === saleId);
      if (!sale || sale.voided) return d;
      return {
        ...d,
        sales: d.sales.map((s) =>
          s.id === saleId ? { ...s, voided: true, voidReason: reason, voidedById: byId, voidedAt: new Date() } : s,
        ),
        // A cancelled sale no longer counts, so its pieces are back on the shelf.
      };
    });
  }, []);

  const editSale = useCallback(
    (
      saleId: string,
      lines: SaleLineRecord[],
      payments: Payment[],
      byId: string,
      reason: SaleEditReason,
      customerId?: string,
    ) => {
      setData((d) => applySaleEdit(d, saleId, { at: new Date(), byId, reason, lines, payments, customerId }));
    },
    [],
  );

  /** After their end of day, a salesperson's fix waits for the owner instead of changing the sale. */
  const requestSaleChange = useCallback((saleId: string, change: Omit<SaleChangeRequest, 'at'>) => {
    setData((d) => ({
      ...d,
      sales: d.sales.map((s) => (s.id === saleId && !s.voided ? { ...s, changeRequest: { ...change, at: new Date() } } : s)),
    }));
  }, []);

  /** The owner approves the change (it is made, with both names kept) or keeps the sale as it was. */
  const answerSaleChange = useCallback((saleId: string, approve: boolean, ownerId: string) => {
    setData((d) => {
      const request = d.sales.find((s) => s.id === saleId)?.changeRequest;
      if (!request) return d;
      const cleared = { ...d, sales: d.sales.map((s) => (s.id === saleId ? { ...s, changeRequest: undefined } : s)) };
      return approve ? applySaleEdit(cleared, saleId, request, ownerId) : cleared;
    });
  }, []);

  const requestVoid = useCallback(
    (saleId: string, byId: string, reason: VoidRequestReason) => {
      setData((d) => ({
        ...d,
        sales: d.sales.map((s) =>
          s.id === saleId && !s.voided
            ? { ...s, voidRequest: { at: new Date(), byId, reason } }
            : s,
        ),
      }));
    },
    [],
  );

  const declineVoidRequest = useCallback((saleId: string) => {
    setData((d) => ({
      ...d,
      sales: d.sales.map((s) =>
        s.id === saleId ? { ...s, voidRequest: undefined } : s,
      ),
    }));
  }, []);

  const sendHandover = useCallback(
    (
      staffId: string,
      cash: Kobo,
      transfer: Kobo,
      note?: string,
      firstCount?: { cash: Kobo; transfer: Kobo },
    ): Handover => {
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
        firstCount:
          firstCount &&
          (firstCount.cash !== cash || firstCount.transfer !== transfer)
            ? firstCount
            : undefined,
        note: note?.trim() || undefined,
        decision: "waiting",
      };
      setData((d) => ({ ...d, handovers: [...d.handovers, handover] }));
      return handover;
    },
    [data.handovers],
  );

  const decideHandover = useCallback(
    (id: string, decision: "accepted" | "flagged", ownerNote?: string) => {
      setData((d) => ({
        ...d,
        handovers: d.handovers.map((h) =>
          h.id === id
            ? { ...h, decision, ownerNote: ownerNote?.trim() || h.ownerNote }
            : h,
        ),
      }));
    },
    [],
  );

  const addStock = useCallback(
    (input: {
      itemId: string;
      pieces: number;
      totalCost: Kobo;
      sellingPrice: Kobo;
      packPrice?: Kobo;
      groupSize?: number;
      groupPrice?: Kobo;
      byId: string;
      why?: string;
    }) => {
      const at = new Date();
      setData((d) => {
        const item = d.items.find((i) => i.id === input.itemId);
        if (!item || input.pieces <= 0 || input.totalCost < 0) return d;
        // A new product's first price isn't a change, so it doesn't go into the price history.
        const priceChanged =
          item.sellingPrice > 0 && input.sellingPrice !== item.sellingPrice;
        return {
          ...d,
          batches: [
            ...d.batches,
            {
              id: `batch-${item.id}-${at.getTime()}`,
              itemId: item.id,
              pieces: input.pieces,
              totalCost: input.totalCost,
              at,
              byId: input.byId,
            },
          ],
          items: d.items.map((i) =>
            i.id === item.id
              ? { ...i, sellingPrice: input.sellingPrice, ...(input.packPrice !== undefined ? { packPrice: input.packPrice } : {}), ...(input.groupPrice !== undefined ? { groupSize: input.groupSize, groupPrice: input.groupPrice } : {}) }
              : i,
          ),
          priceChanges: [
            ...d.priceChanges,
            ...(priceChanged
              ? [
                  {
                    id: `price-${item.id}-${at.getTime()}`,
                    itemId: item.id,
                    at,
                    byId: input.byId,
                    from: item.sellingPrice,
                    to: input.sellingPrice,
                    why: input.why,
                  },
                ]
              : []),
            ...packPriceChange(item, input.packPrice, at, input.byId),
            ...groupPriceChange(item, input.groupSize, input.groupPrice, at, input.byId),
          ],
        };
      });
    },
    [],
  );

  const addExpense = useCallback(
    (input: {
      amount: Kobo;
      category: ExpenseCategory;
      note?: string;
      at: Date;
    }): Expense => {
      const expense: Expense = {
        id: `exp-${Date.now()}`,
        amount: input.amount,
        category: input.category,
        note: input.note?.trim() || undefined,
        at: input.at,
      };
      setData((d) => ({ ...d, expenses: [...d.expenses, expense] }));
      return expense;
    },
    [],
  );

  const addCustomer = useCallback(
    (input: { name: string; phone?: string; byId: string }): Customer => {
      const name = input.name.replace(/\s+/g, " ").trim();
      const existing = data.customers.find(
        (c) => normaliseName(c.name) === normaliseName(name),
      );
      if (existing) return existing;
      const customer: Customer = {
        id: `cust-${Date.now()}`,
        name,
        phone: input.phone?.trim() || undefined,
        addedAt: new Date(),
        addedById: input.byId,
      };
      setData((d) => ({ ...d, customers: [...d.customers, customer] }));
      return customer;
    },
    [data.customers],
  );

  const receivePayment = useCallback(
    (input: {
      customerId: string;
      amount: Kobo;
      method: MoneyInMethod;
      byId: string;
    }): DebtPayment => {
      const payment: DebtPayment = {
        id: `debt-${Date.now()}`,
        ...input,
        at: new Date(),
      };
      setData((d) => ({ ...d, debtPayments: [...d.debtPayments, payment] }));
      return payment;
    },
    [],
  );

  const updateItem = useCallback((itemId: string, changes: ItemChanges, byId: string) => {
    const at = new Date();
    const { why, avgCost, ...fields } = changes;
    setData((d) => {
      const item = d.items.find((i) => i.id === itemId);
      if (!item) return d;
      const next: Item = { ...item, ...fields };
      const priceChanged = next.sellingPrice !== item.sellingPrice;
      // A corrected buying price is kept as a record, so every phone works out the same cost.
      const costNow = withStock(d).items.find((i) => i.id === itemId)?.avgCost;
      const costFixed = avgCost !== undefined && avgCost !== costNow;
      return {
        ...d,
        items: d.items.map((i) => (i.id === itemId ? next : i)),
        costFixes: costFixed
          ? [...(d.costFixes ?? []), { id: `cost-${itemId}-${at.getTime()}`, itemId, at, byId, cost: avgCost }]
          : d.costFixes,
        priceChanges: [
          ...d.priceChanges,
          ...(priceChanged
            ? [{ id: `price-${itemId}-${at.getTime()}`, itemId, at, byId, from: item.sellingPrice, to: next.sellingPrice, why: why?.trim() || undefined }]
            : []),
          ...packPriceChange(item, fields.packPrice, at, byId, why),
          ...groupPriceChange(item, fields.groupSize, fields.groupPrice, at, byId, why),
        ],
      };
    });
  }, []);

  const addProduct = useCallback((input: NewProduct): Item => {
    const stamp = Date.now();
    const typed = input.newFamily?.trim();
    // No family chosen: it goes in Other, made the first time it is needed.
    const newFamily = input.familyId
      ? null
      : { id: typed ? `family-${stamp}` : OTHER_FAMILY_ID, name: typed || OTHER_FAMILY };
    const item: Item = {
      id: `item-${stamp}`,
      familyId: input.familyId ?? newFamily?.id ?? OTHER_FAMILY_ID,
      name: input.name.replace(/\s+/g, " ").trim(),
      packWord: input.packWord,
      piecesPerPack: input.packWord === "piece" ? 1 : input.piecesPerPack,
      pieces: 0,
      avgCost: 0,
      lastCost: 0,
      sellingPrice: 0,
      lowStockLevel: input.lowStockLevel,
      addedAt: new Date(),
    };
    setData((d) => {
      // Never make a twin: an "Other" (or a typed family) the shop already has is used.
      const twin = newFamily ? d.families.find((f) => sameName(f.name, newFamily.name)) : undefined;
      return {
        ...d,
        families: newFamily && !twin ? [...d.families, newFamily] : d.families,
        items: [...d.items, { ...item, familyId: twin?.id ?? item.familyId }],
      };
    });
    return item;
  }, []);

  const startStockCheck = useCallback((itemIds: string[]) => {
    setStockCheckDraft({
      startedAt: new Date(),
      itemIds,
      counts: {},
      recorded: {},
    });
  }, []);

  const setStockCount = useCallback(
    (itemId: string, counted: number | null) => {
      // Keep what the records say right now, so sales after this moment don't make the count look wrong.
      const recordedNow = data.items.find((i) => i.id === itemId)?.pieces ?? 0;
      setStockCheckDraft((s) => {
        if (!s) return s;
        const counts = { ...s.counts };
        const recorded = { ...s.recorded };
        if (counted === null) {
          delete counts[itemId];
          delete recorded[itemId];
        } else {
          counts[itemId] = counted;
          recorded[itemId] = recordedNow;
        }
        return { ...s, counts, recorded };
      });
    },
    [data.items],
  );

  const cancelStockCheck = useCallback(() => setStockCheckDraft(null), []);

  const finishStockCheck = useCallback(
    (byId: string, reasons: Record<string, DifferenceReason>) => {
      const draft = stockCheckDraft;
      if (!draft) return;
      const at = new Date();
      const counted = (id: string) =>
        draft.itemIds.includes(id) && draft.counts[id] !== undefined;
      setData((saved) => {
        const d = withStock(saved);
        const recordedThen = (i: Item) => draft.recorded[i.id] ?? i.pieces;
        const rows = d.items
          .filter((i) => counted(i.id))
          .map((i) => ({
            itemId: i.id,
            recorded: recordedThen(i),
            counted: draft.counts[i.id],
            unitCost: i.avgCost,
            reason:
              draft.counts[i.id] !== recordedThen(i) ? reasons[i.id] : undefined,
            decision: "accepted" as const,
          }));
        return {
          ...d,
          stockChecks: [
            ...d.stockChecks,
            { id: `check-${at.getTime()}`, at, byId, rows },
          ],
          // Stock moves by the difference found (counted − recorded), so sales made since the count stay counted.
        };
      });
      setStockCheckDraft(null);
    },
    [stockCheckDraft],
  );

  const saveStaff = useCallback(
    (draft: StaffDraft): Person | null => {
      const existing = draft.id
        ? data.people.find((p) => p.id === draft.id && p.role !== "owner")
        : undefined;
      if (draft.id && !existing) return null;
      const others = data.people.filter((p) => p.id !== draft.id);
      if (!checkStaff({ name: draft.name, phone: draft.phone }, others).ok)
        return null;
      const person: Person = {
        ...existing,
        id: existing?.id ?? `staff-${Date.now()}`,
        name: draft.name.replace(/\s+/g, " ").trim(),
        role: draft.role,
        active: existing?.active ?? true,
        phone: draft.phone.trim() ? (normalisePhone(draft.phone) ?? undefined) : undefined,
        // Only managers can ever see money; a salesperson never can.
        canSeeMoney: draft.role === "manager" && draft.canSeeMoney,
        addedAt: existing?.addedAt ?? new Date(),
      };
      setData((d) => ({
        ...d,
        people: existing
          ? d.people.map((p) => (p.id === person.id ? person : p))
          : [...d.people, person],
      }));
      return person;
    },
    [data.people],
  );

  const setStaffActive = useCallback((id: string, active: boolean) => {
    setData((d) => ({
      ...d,
      people: d.people.map((p) =>
        p.id === id && p.role !== "owner" ? { ...p, active } : p,
      ),
    }));
  }, []);

  const markAlertsSeen = useCallback(() => {
    setData((d) => ({ ...d, alertsSeenAt: new Date() }));
  }, []);

  const updateShop = useCallback((settings: ShopSettings) => {
    setData((d) => ({
      ...d,
      shop: {
        ...d.shop,
        ...settings,
        name: settings.name.replace(/\s+/g, " ").trim() || d.shop.name,
        ownerName:
          settings.ownerName.replace(/\s+/g, " ").trim() || d.shop.ownerName,
        defaultLowStock: Math.max(0, Math.round(settings.defaultLowStock)),
      },
    }));
  }, []);

  const startStaffCount = useCallback(
    (personId: string, itemIds: string[], requestId?: string) => {
      setStaffCountLists((l) => ({
        ...l,
        [personId]: { startedAt: new Date(), itemIds, requestId },
      }));
    },
    [],
  );

  const endStaffCount = useCallback((personId: string) => {
    setStaffCountLists((l) => {
      const next = { ...l };
      delete next[personId];
      return next;
    });
  }, []);

  const saveStaffCount = useCallback(
    (personId: string, itemId: string, counted: number): boolean => {
      const now = new Date();
      const item = data.items.find((i) => i.id === itemId);
      if (!item || counted < 0 || !Number.isInteger(counted)) return false;
      const sent = data.handovers
        .filter((h) => h.staffId === personId)
        .map((h) => h.at);
      // Their own count of this item today that the owner hasn't decided on yet.
      const mine = data.staffCounts
        .filter(
          (c) =>
            c.byId === personId &&
            c.itemId === itemId &&
            c.status === "waiting" &&
            !isCountLocked(c, sent, now),
        )
        .at(-1);
      setData((d) => {
        if (mine) {
          return {
            ...d,
            staffCounts: d.staffCounts.map((c) =>
              c.id === mine.id
                ? {
                    ...c,
                    changes: [
                      ...(c.changes ?? []),
                      { at: c.at, counted: c.counted, recorded: c.recorded },
                    ],
                    at: now,
                    counted,
                    recorded: item.pieces,
                  }
                : c,
            ),
          };
        }
        const count: StaffCount = {
          id: `count-${personId}-${itemId}-${now.getTime()}`,
          itemId,
          byId: personId,
          at: now,
          counted,
          recorded: item.pieces,
          status: "waiting",
        };
        return { ...d, staffCounts: [...d.staffCounts, count] };
      });
      return true;
    },
    [data.items, data.handovers, data.staffCounts],
  );

  const requestCount = useCallback((itemIds: string[], byId: string) => {
    const at = new Date();
    setData((d) => ({
      ...d,
      countRequests: [
        ...d.countRequests,
        { id: `request-${at.getTime()}`, at, byId, itemIds },
      ],
    }));
  }, []);

  const closeCountRequest = useCallback((id: string) => {
    setData((d) => ({
      ...d,
      countRequests: d.countRequests.map((r) =>
        r.id === id ? { ...r, closed: true } : r,
      ),
    }));
  }, []);

  const decideCounts = useCallback(
    (input: {
      itemId: string;
      decision: "accept" | "ignore" | "recount";
      countId?: string;
      reason?: DifferenceReason;
      byId: string;
    }) => {
      const at = new Date();
      setData((saved) => {
        const d = withStock(saved);
        const item = d.items.find((i) => i.id === input.itemId);
        const waiting = d.staffCounts.filter(
          (c) => c.itemId === input.itemId && c.status === "waiting",
        );
        if (!item || waiting.length === 0) return d;
        const chosen =
          waiting.find((c) => c.id === input.countId) ?? waiting.at(-1)!;
        const status: StaffCount["status"] =
          input.decision === "accept"
            ? "accepted"
            : input.decision === "ignore"
              ? "ignored"
              : "recount";
        const staffCounts = d.staffCounts.map((c) =>
          c.itemId === input.itemId && c.status === "waiting"
            ? { ...c, status, decidedAt: at }
            : c,
        );

        if (input.decision === "recount") {
          return {
            ...d,
            staffCounts,
            countRequests: [
              ...d.countRequests,
              {
                id: `request-${at.getTime()}`,
                at,
                byId: input.byId,
                itemIds: [input.itemId],
              },
            ],
          };
        }

        const differs = chosen.counted !== chosen.recorded;
        return {
          ...d,
          staffCounts,
          // The history keeps every decision, ignored ones too.
          stockChecks: [
            ...d.stockChecks,
            {
              id: `check-${input.itemId}-${at.getTime()}`,
              at,
              byId: input.byId,
              rows: [
                {
                  itemId: input.itemId,
                  recorded: chosen.recorded,
                  counted: chosen.counted,
                  unitCost: item.avgCost,
                  reason: differs ? input.reason : undefined,
                  countedById: chosen.byId,
                  decision:
                    input.decision === "accept" ? "accepted" : "ignored",
                },
              ],
            },
          ],
        };
      });
    },
    [],
  );

  const value = useMemo<ShopStore>(
    () => ({
      data,
      cart,
      addToCart,
      setCartQty,
      setCartPrice,
      sellAsGroup,
      clearCart,
      recordSale,
      voidSale,
      editSale,
      requestVoid,
      declineVoidRequest,
      requestSaleChange,
      answerSaleChange,
      sendHandover,
      decideHandover,
      addStock,
      addExpense,
      addCustomer,
      receivePayment,
      addProduct,
      updateItem,
      stockCheckDraft,
      startStockCheck,
      setStockCount,
      cancelStockCheck,
      finishStockCheck,
      saveStaff,
      setStaffActive,
      updateShop,
      markAlertsSeen,
      staffCountLists,
      startStaffCount,
      endStaffCount,
      saveStaffCount,
      requestCount,
      closeCountRequest,
      decideCounts,
      syncStatus,
    }),
    [
      syncStatus,
      data,
      cart,
      addToCart,
      setCartQty,
      setCartPrice,
      sellAsGroup,
      clearCart,
      recordSale,
      voidSale,
      editSale,
      requestVoid,
      declineVoidRequest,
      requestSaleChange,
      answerSaleChange,
      sendHandover,
      decideHandover,
      addStock,
      addExpense,
      addCustomer,
      receivePayment,
      addProduct,
      updateItem,
      stockCheckDraft,
      startStockCheck,
      setStockCount,
      cancelStockCheck,
      finishStockCheck,
      saveStaff,
      setStaffActive,
      updateShop,
      markAlertsSeen,
      staffCountLists,
      startStaffCount,
      endStaffCount,
      saveStaffCount,
      requestCount,
      closeCountRequest,
      decideCounts,
    ],
  );

  // Show nothing until the saved shop is read, so the sample shop never flashes up first.
  if (!loaded) return null;
  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useShop(): ShopStore {
  const s = useContext(StoreContext);
  if (!s) throw new Error("useShop must be used inside <ShopStoreProvider>");
  return s;
}

/** "Now" for figures. Fixed while a screen is open so totals don't jump about. */
export function useNow(): Date {
  const [now] = useState(() => new Date());
  return now;
}
