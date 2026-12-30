/**
 * The shapes the screens read. They mirror the planned Supabase tables (PLAN.md → Data model),
 * so swapping sample data for the real database changes the store, not the screens.
 * All money is whole kobo.
 */
import type {
  DifferenceReason,
  Kobo,
  MoneyInMethod,
  PackSale,
  Payment,
  PriceChangeReason,
  SaleEditReason,
  StockState,
  VoidRequestReason,
} from "@/domain";

export type StaffRole = "owner" | "manager" | "salesperson";

export type Person = {
  id: string;
  /** Full name as the owner typed it, e.g. "Amaka Okafor". */
  name: string;
  role: StaffRole;
  active: boolean;
  /** 0XXXXXXXXXX. With it, the person can join from their own phone with an SMS code. */
  phone?: string;
  /**
   * A PIN has been set for the shared shop phone. The PIN itself is never kept here:
   * Supabase stores only a hash (staff.pin_hash).
   */
  hasPin?: boolean;
  /** Managers only: the owner lets them see buying prices, profit and stock worth. Salespeople never can. */
  canSeeMoney?: boolean;
  addedAt?: Date;
};

export type Family = { id: string; name: string };

export type Item = {
  id: string;
  familyId: string;
  /** Variant name, e.g. "Chicken 70g". */
  name: string;
  /** What a pack is called in this shop: carton, crate, pack, bag. */
  packWord: string;
  piecesPerPack: number;
  /**
   * Pieces on the shelf, average and last buying price. WORKED OUT from the history (deliveries, sales, counts,
   * cost fixes) every time the shop changes, never set by hand: see src/data/stock.ts.
   */
  pieces: number;
  avgCost: Kobo;
  lastCost: Kobo;
  sellingPrice: Kobo;
  /** Selling price of a whole carton, set by the shop. 0 or missing: it isn't sold by the carton. */
  packPrice?: Kobo;
  /** "3 for ₦100": how many go together, and their price. Price 0 or missing: it isn't sold in groups. */
  groupSize?: number;
  groupPrice?: Kobo;
  lowStockLevel: number;
  /** When it was added to the shop, so a new product isn't called "not selling" before it has had a chance. */
  addedAt?: Date;
};

export type Batch = {
  id: string;
  itemId: string;
  pieces: number;
  totalCost: Kobo;
  at: Date;
  byId: string;
};

/** The owner corrected an item's buying price by hand (Edit product). Holds until the next delivery. */
export type CostFix = {
  id: string;
  itemId: string;
  at: Date;
  byId: string;
  cost: Kobo;
};

/** Price history: every change to an item's selling price, and why (e.g. the buying price went up). */
export type PriceChange = {
  id: string;
  itemId: string;
  at: Date;
  byId: string;
  from: Kobo;
  to: Kobo;
  /** "Cost went up (₦230 → ₦280)" when it came from Add stock. */
  why?: string;
  /** Set when it is the price of a whole carton that changed. */
  packWord?: string;
};

export type SaleLineRecord = {
  itemId: string;
  qty: number;
  listPrice: Kobo;
  unitPrice: Kobo;
  unitCost: Kobo;
  priceChangeReason?: PriceChangeReason;
  /** Sold by the carton. qty is still in pieces: see PackSale. */
  pack?: PackSale;
};

export type Sale = {
  id: string;
  at: Date;
  staffId: string;
  lines: SaleLineRecord[];
  payments: Payment[];
  voided: boolean;
  voidReason?: string;
  /** Who cancelled it, and when. */
  voidedById?: string;
  voidedAt?: Date;
  /** False while it's only on this phone. */
  synced: boolean;
  /** Every fix after the sale was recorded, oldest first, each keeping what it was before. The owner sees them all. */
  edits?: SaleEditRecord[];
  /** A salesperson asked the owner to void this sale. Only the owner can void. */
  voidRequest?: { at: Date; byId: string; reason: VoidRequestReason };
  /** A salesperson asked to change this sale after their end of day. It counts only when the owner approves. */
  changeRequest?: SaleChangeRequest;
  /** Who owes the Pay later part. Required when any payment is Pay later. */
  customerId?: string;
};

/** A customer who has bought on Pay later. Only kept so the shop knows who owes what. */
export type Customer = {
  id: string;
  name: string;
  phone?: string;
  addedAt: Date;
  addedById: string;
};

/** Money a customer paid towards what they owe. Not a sale: money made and stock don't change. */
export type DebtPayment = {
  id: string;
  customerId: string;
  amount: Kobo;
  method: MoneyInMethod;
  at: Date;
  byId: string;
};

/** A finished stock check: what the records said, what was counted, and why any difference. */
export type StockCheckRecord = {
  id: string;
  at: Date;
  byId: string;
  rows: {
    itemId: string;
    recorded: number;
    counted: number;
    unitCost: Kobo;
    reason?: DifferenceReason;
    /** Who counted it, when it came from a staff count the owner accepted or ignored. */
    countedById?: string;
    /** Ignored: the records stayed as they were, but the difference is kept here. */
    decision?: "accepted" | "ignored";
  }[];
};

/**
 * One person's count of one item, waiting for the owner. Staff count blind. `recorded` is what the records
 * said at the moment of counting, so sales in between never make a count look wrong.
 */
export type StaffCount = {
  id: string;
  itemId: string;
  byId: string;
  at: Date;
  counted: number;
  recorded: number;
  /** Earlier numbers the same person typed that day, oldest first. The owner sees them. */
  changes?: { at: Date; counted: number; recorded: number }[];
  status: "waiting" | "accepted" | "ignored" | "recount";
  decidedAt?: Date;
};

/** The owner asks staff to count some items. Shows on their Today screen until done or closed. */
export type CountRequest = {
  id: string;
  at: Date;
  byId: string;
  itemIds: string[];
  closed?: boolean;
};

/** A stock check in progress. "Save and finish later" keeps it. */
export type StockCheckDraft = {
  startedAt: Date;
  itemIds: string[];
  counts: Record<string, number>;
  /** What the records said when each item was counted. Finishing moves stock by the difference. */
  recorded: Record<string, number>;
};

/** The items a salesperson chose (or was asked) to count. Their counts are saved one by one as StaffCounts. */
export type StaffCountList = { startedAt: Date; itemIds: string[]; requestId?: string };

export type SaleEditRecord = {
  at: Date;
  byId: string;
  reason: SaleEditReason;
  before: { lines: SaleLineRecord[]; payments: Payment[] };
  /** Set when a salesperson asked for this change and the owner approved it. */
  approvedById?: string;
};

export type SaleChangeRequest = {
  at: Date;
  byId: string;
  reason: SaleEditReason;
  lines: SaleLineRecord[];
  payments: Payment[];
  customerId?: string;
};

export const EXPENSE_CATEGORIES = [
  { value: "transport", label: "Transport" },
  { value: "rent", label: "Rent" },
  { value: "light-fuel", label: "Light and fuel" },
  { value: "salary", label: "Salary" },
  { value: "shop-supplies", label: "Shop supplies" },
  { value: "other", label: "Other" },
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]["value"];

export type Expense = {
  id: string;
  amount: Kobo;
  category: ExpenseCategory;
  note?: string;
  at: Date;
};

/**
 * What a salesperson sends at end of day: the cash they hand over and the transfers that reached the shop.
 * It covers their sales from `from` up to `at`. Sending again later the same day covers only the newer sales.
 * Once sent, those sales are locked for the salesperson; the owner can still fix them.
 */
export type Handover = {
  id: string;
  staffId: string;
  /** Start of what this handover covers (start of the day, or just after the previous handover). */
  from: Date;
  /** When it was sent. */
  at: Date;
  cash: Kobo;
  transfer: Kobo;
  /** The first count, kept only when the salesperson counted again and sent a different amount. */
  firstCount?: { cash: Kobo; transfer: Kobo };
  note?: string;
  /** The owner's answer. Accepted handovers feed the month; flagged ones stay open. */
  decision: "waiting" | "accepted" | "flagged";
  ownerNote?: string;
};

export type Shop = {
  name: string;
  ownerName: string;
  area: string;
  /** 0XXXXXXXXXX, optional. */
  phone?: string;
  /** Staff may change a price at the till (lowering it always needs a reason). */
  staffCanChangePrices: boolean;
  /** "Warn me at" for new products, in pieces. */
  defaultLowStock: number;
  stockCheckReminder: "weekly" | "monthly";
};

export type CartLine = {
  itemId: string;
  /** In pieces, also when sold by the carton. */
  qty: number;
  unitPrice: Kobo;
  priceChangeReason?: PriceChangeReason;
  pack?: PackSale;
};

export type ShopData = {
  shop: Shop;
  people: Person[];
  families: Family[];
  items: Item[];
  batches: Batch[];
  sales: Sale[];
  expenses: Expense[];
  handovers: Handover[];
  priceChanges: PriceChange[];
  customers: Customer[];
  debtPayments: DebtPayment[];
  stockChecks: StockCheckRecord[];
  staffCounts: StaffCount[];
  countRequests: CountRequest[];
  costFixes?: CostFix[];
  /** Stock from before the history began (sample shop, older saves). Real new shops have none. */
  opening?: Record<string, StockState>;
  /**
   * Staff phones only: pieces left on each product as Supabase worked them out (staff can't read deliveries),
   * and when. Their own sales after that are taken off on the phone. Never sent.
   */
  serverStock?: { at: Date; pieces: Record<string, number> };
  /** When the owner last looked at her notifications: anything newer shows as new on the bell. */
  alertsSeenAt?: Date;
};
