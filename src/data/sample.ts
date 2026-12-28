/**
 * SAMPLE DATA for Ngozi Stores, built around the figures in the designs. Generated fresh relative to
 * "now" so Today always has sales. The random numbers are seeded, so it looks the same every time.
 * Replaced by Supabase later — screens never import this file directly, only the store.
 */
import { naira, payAllWith, soldByMethod, type Payment } from '@/domain';
import { daysAgo } from '@/lib/time';

import type { Batch, Customer, DebtPayment, Expense, Family, Handover, Item, Person, Sale, ShopData, StaffCount } from './types';

const DAYS_OF_HISTORY = 60;

const people: Person[] = [
  { id: 'ngozi', name: 'Ngozi', role: 'owner', active: true, phone: '08031112222' },
  { id: 'amaka', name: 'Amaka', role: 'salesperson', active: true, phone: '08035551212', hasPin: true },
  { id: 'tunde', name: 'Tunde', role: 'salesperson', active: true, hasPin: true },
  { id: 'bisi', name: 'Bisi', role: 'manager', active: true, phone: '08024445555' },
];

const families: Family[] = [
  { id: 'indomie', name: 'Indomie' },
  { id: 'peak', name: 'Peak Milk' },
  { id: 'coke', name: 'Coke' },
  { id: 'golden-penny', name: 'Golden Penny' },
  { id: 'milo', name: 'Milo' },
];

type Seed = Omit<Item, 'avgCost' | 'lastCost' | 'sellingPrice'> & {
  cost: number;
  sell: number;
  /** How many of this sell on a typical day. */
  perDay: number;
};

const seeds: Seed[] = [
  { id: 'indomie-chicken', familyId: 'indomie', name: 'Chicken 70g', packWord: 'carton', piecesPerPack: 40, pieces: 32, cost: 230, sell: 300, lowStockLevel: 10, perDay: 18 },
  { id: 'indomie-onion', familyId: 'indomie', name: 'Onion Chicken 70g', packWord: 'carton', piecesPerPack: 40, pieces: 8, cost: 230, sell: 300, lowStockLevel: 10, perDay: 6 },
  { id: 'indomie-belle-full', familyId: 'indomie', name: 'Belle-Full 120g', packWord: 'carton', piecesPerPack: 24, pieces: 15, cost: 350, sell: 450, lowStockLevel: 10, perDay: 3 },
  { id: 'peak-sachet', familyId: 'peak', name: 'Sachet', packWord: 'pack', piecesPerPack: 12, pieces: 140, cost: 250, sell: 300, lowStockLevel: 24, perDay: 14 },
  { id: 'peak-tin', familyId: 'peak', name: 'Tin 400g', packWord: 'carton', piecesPerPack: 12, pieces: 2, cost: 900, sell: 1_100, lowStockLevel: 5, perDay: 0 },
  { id: 'coke-50cl', familyId: 'coke', name: '50cl', packWord: 'crate', piecesPerPack: 12, pieces: 48, cost: 250, sell: 350, lowStockLevel: 12, perDay: 10 },
  { id: 'coke-1l', familyId: 'coke', name: '1L', packWord: 'crate', piecesPerPack: 12, pieces: 0, cost: 600, sell: 800, lowStockLevel: 6, perDay: 2 },
  { id: 'semovita-2kg', familyId: 'golden-penny', name: 'Semovita 2kg', packWord: 'bag', piecesPerPack: 1, pieces: 9, cost: 2_900, sell: 3_400, lowStockLevel: 3, perDay: 1 },
  { id: 'milo-400g', familyId: 'milo', name: 'Milo 400g', packWord: 'carton', piecesPerPack: 12, pieces: 20, cost: 2_100, sell: 2_600, lowStockLevel: 4, perDay: 1 },
];

/** Small seeded random number generator (mulberry32), so the sample looks the same on every run. */
function random(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSampleShop(now: Date): ShopData {
  const rand = random(20261112);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const between = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

  const items: Item[] = seeds.map(({ cost, sell, perDay: _perDay, ...rest }) => ({
    ...rest,
    avgCost: naira(cost),
    lastCost: naira(cost),
    sellingPrice: naira(sell),
  }));

  // Stock arrives every week or so; one carton of Indomie came in on Monday at the old price.
  const batches: Batch[] = [];
  for (let d = DAYS_OF_HISTORY; d >= 0; d -= 7) {
    for (const s of seeds) {
      if (s.perDay === 0 && d < 30) continue;
      const packs = Math.max(1, Math.round((s.perDay * 7) / s.piecesPerPack));
      const pieces = packs * s.piecesPerPack;
      batches.push({
        id: `batch-${s.id}-${d}`,
        itemId: s.id,
        pieces,
        totalCost: pieces * naira(s.cost),
        at: new Date(daysAgo(now, d).getTime() + 9 * 3600_000),
        byId: 'ngozi',
      });
    }
  }

  // Sales: Amaka and Tunde most days, Ngozi sometimes, Bisi rarely (she's new).
  const sellers = ['amaka', 'amaka', 'tunde', 'tunde', 'ngozi'];
  const sellable = seeds.filter((s) => s.perDay > 0);
  const weighted = sellable.flatMap((s) => Array.from({ length: s.perDay }, () => s));
  const sales: Sale[] = [];
  let n = 0;

  for (let d = DAYS_OF_HISTORY; d >= 0; d -= 1) {
    const day = daysAgo(now, d);
    const count = d === 0 ? 24 : between(14, 26);
    // Past days: spread across 8:00–20:00. Today: spread from the start of the day up to now, so Today always
    // has sales however early it is (it's sample data — real shops open when they open).
    const minutesSoFar = Math.max(1, Math.floor((now.getTime() - day.getTime()) / 60_000) - 1);
    for (let i = 0; i < count; i += 1) {
      const minutes =
        d === 0
          ? Math.floor((i / count) * minutesSoFar)
          : 8 * 60 + Math.floor((i / count) * 12 * 60) + between(0, 20);
      const at = new Date(day.getTime() + minutes * 60_000);
      if (at > now) break;

      const lines = new Map<string, number>();
      for (let k = 0, kinds = between(1, 3); k < kinds; k += 1) {
        const s = pick(weighted);
        lines.set(s.id, (lines.get(s.id) ?? 0) + between(1, s.perDay > 8 ? 4 : 2));
      }
      const saleLines = [...lines].map(([itemId, qty]) => {
        const s = seeds.find((x) => x.id === itemId)!;
        return { itemId, qty, listPrice: naira(s.sell), unitPrice: naira(s.sell), unitCost: naira(s.cost) };
      });
      const total = saleLines.reduce((t, l) => t + l.qty * l.unitPrice, 0);

      const r = rand();
      let payments: Payment[];
      if (r < 0.5) payments = payAllWith(total, 'cash');
      else if (r < 0.8) payments = payAllWith(total, 'transfer');
      else if (r < 0.92 || total < naira(1_000)) payments = payAllWith(total, 'pos');
      else payments = [
        { method: 'cash', amount: naira(1_000) },
        { method: 'transfer', amount: total - naira(1_000) },
      ];

      n += 1;
      sales.push({ id: `sale-${n}`, at, staffId: pick(sellers), lines: saleLines, payments, voided: false, synced: true });
    }
  }

  // Two price changes today, as in the designs: a bargain on Peak sachets and a regular customer.
  const today = sales.filter((s) => s.at >= daysAgo(now, 0));
  const bargain = today.find((s) => s.lines.some((l) => l.itemId === 'peak-sachet'));
  bargain?.lines.forEach((l) => {
    if (l.itemId === 'peak-sachet') Object.assign(l, { unitPrice: naira(250), priceChangeReason: 'bargained' });
  });
  if (bargain) bargain.payments = payAllWith(bargain.lines.reduce((t, l) => t + l.qty * l.unitPrice, 0), 'cash');

  // Last sale of today hasn't reached the internet yet.
  if (today.length) today[today.length - 1].synced = false;

  // Pay later customers:
  // - Mama Chidi took ₦4,500 of goods from Amaka 3 days ago and paid ₦2,500 cash yesterday: still owes ₦2,000.
  // - Mr Emeka took two Milo 12 days ago, paid ₦1,200 cash then and the rest in two payments: paid in full.
  // - Iya Basira took 5 Coke from Tunde today: owes ₦1,750.
  const at = (d: number, hour: number) => new Date(daysAgo(now, d).getTime() + hour * 3600_000);
  const line = (itemId: string, qty: number) => {
    const s = seeds.find((x) => x.id === itemId)!;
    return { itemId, qty, listPrice: naira(s.sell), unitPrice: naira(s.sell), unitCost: naira(s.cost) };
  };
  const customers: Customer[] = [
    { id: 'cust-mama-chidi', name: 'Mama Chidi', phone: '0803 555 0147', addedAt: at(3, 15), addedById: 'amaka' },
    { id: 'cust-emeka', name: 'Mr Emeka', addedAt: at(12, 11), addedById: 'tunde' },
    { id: 'cust-iya-basira', name: 'Iya Basira', addedAt: at(0, 0.5), addedById: 'tunde' },
  ];
  const credit: Sale[] = [
    {
      id: 'sale-later-chidi',
      at: at(3, 15),
      staffId: 'amaka',
      customerId: 'cust-mama-chidi',
      lines: [line('indomie-chicken', 10), line('peak-sachet', 5)],
      payments: [{ method: 'later', amount: naira(4_500) }],
      voided: false,
      synced: true,
    },
    {
      id: 'sale-later-emeka',
      at: at(12, 11),
      staffId: 'tunde',
      customerId: 'cust-emeka',
      lines: [line('milo-400g', 2)],
      payments: [
        { method: 'cash', amount: naira(1_200) },
        { method: 'later', amount: naira(4_000) },
      ],
      voided: false,
      synced: true,
    },
  ];
  // Today's only if the day has started long enough ago (sample data is made fresh on every open).
  const basiraAt = new Date(Math.min(at(0, 0.5).getTime(), now.getTime() - 60_000));
  if (basiraAt >= daysAgo(now, 0)) {
    credit.push({
      id: 'sale-later-basira',
      at: basiraAt,
      staffId: 'tunde',
      customerId: 'cust-iya-basira',
      lines: [line('coke-50cl', 5)],
      payments: [{ method: 'later', amount: naira(1_750) }],
      voided: false,
      synced: true,
    });
  }
  sales.push(...credit);
  sales.sort((a, b) => a.at.getTime() - b.at.getTime());

  const debtPayments: DebtPayment[] = [
    { id: 'debt-chidi-1', customerId: 'cust-mama-chidi', amount: naira(2_500), method: 'cash', at: at(1, 17), byId: 'amaka' },
    { id: 'debt-emeka-1', customerId: 'cust-emeka', amount: naira(2_000), method: 'transfer', at: at(9, 10), byId: 'ngozi' },
    { id: 'debt-emeka-2', customerId: 'cust-emeka', amount: naira(2_000), method: 'cash', at: at(6, 18), byId: 'ngozi' },
  ];

  const expenses: Expense[] = [];
  for (let d = DAYS_OF_HISTORY; d >= 0; d -= 1) {
    const at = new Date(daysAgo(now, d).getTime() + 12 * 3600_000);
    if (at > now) continue;
    const date = at.getDate();
    if (date === 1) expenses.push({ id: `exp-rent-${d}`, amount: naira(12_000), category: 'rent', at });
    if (date === 28) expenses.push({ id: `exp-salary-${d}`, amount: naira(3_000), category: 'salary', note: 'Bisi helper', at });
    if (d % 3 === 0) expenses.push({ id: `exp-transport-${d}`, amount: naira(pick([2_200, 2_800, 3_400])), category: 'transport', note: 'Bike to market', at });
    if (d % 7 === 2) expenses.push({ id: `exp-light-${d}`, amount: naira(2_100), category: 'light-fuel', note: 'Fuel for generator', at });
    if (d % 14 === 5) expenses.push({ id: `exp-supplies-${d}`, amount: naira(800), category: 'shop-supplies', note: 'Nylon bags', at });
  }

  // Handovers for every past day Amaka and Tunde sold. Everything matched except Amaka 4 days ago
  // (₦2,500 cash missing, accepted) and yesterday (₦4,500 cash missing, still waiting for the owner).
  // Tunde's yesterday is waiting too. Nobody has sent today's yet. Bisi is new and hasn't sold.
  const handovers: Handover[] = [];
  for (let d = DAYS_OF_HISTORY; d >= 1; d -= 1) {
    const from = daysAgo(now, d);
    const to = daysAgo(now, d - 1);
    for (const staffId of ['amaka', 'tunde']) {
      const theirs = sales.filter((s) => s.staffId === staffId && s.at >= from && s.at < to);
      if (!theirs.length) continue;
      const sold = soldByMethod(theirs);
      const handoverAt = new Date(from.getTime() + 20 * 3600_000 + 30 * 60_000);
      // Money collected for earlier Pay later sales is handed over with the day's cash and transfers.
      const took = debtPayments.filter((p) => p.byId === staffId && p.at >= from && p.at <= handoverAt);
      const tookCash = took.filter((p) => p.method === 'cash').reduce((t, p) => t + p.amount, 0);
      const tookTransfer = took.filter((p) => p.method === 'transfer').reduce((t, p) => t + p.amount, 0);
      const short = staffId === 'amaka' ? (d === 1 ? naira(4_500) : d === 4 ? naira(2_500) : 0) : 0;
      handovers.push({
        id: `handover-${staffId}-${d}`,
        staffId,
        from,
        at: handoverAt,
        cash: Math.max(sold.cash + tookCash - short, 0),
        transfer: sold.transfer + tookTransfer,
        note: staffId === 'amaka' && d === 1 ? 'A customer said she would pay tomorrow.' : undefined,
        decision: d === 1 ? 'waiting' : 'accepted',
        ownerNote: staffId === 'amaka' && d === 4 ? 'She said some sachets were damaged in the rain.' : undefined,
      });
    }
  }

  // Staff counts from earlier today, waiting for Ngozi. Each keeps what the records said at that moment,
  // so the pieces sold after it are added back here.
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 1);
  const minsAgo = (m: number) => new Date(Math.max(now.getTime() - m * 60_000, dayStart.getTime()));
  const recordsAt = (itemId: string, at: Date) =>
    (items.find((i) => i.id === itemId)?.pieces ?? 0) +
    sales
      .filter((s) => !s.voided && s.at > at)
      .flatMap((s) => s.lines)
      .filter((l) => l.itemId === itemId)
      .reduce((t, l) => t + l.qty, 0);
  const staffCount = (id: string, itemId: string, byId: string, mins: number, difference: number): StaffCount => {
    const at = minsAgo(mins);
    const recorded = recordsAt(itemId, at);
    return { id, itemId, byId, at, counted: Math.max(recorded + difference, 0), recorded, status: 'waiting' };
  };
  const staffCounts: StaffCount[] = [
    staffCount('count-1', 'indomie-chicken', 'amaka', 240, -2),
    staffCount('count-2', 'indomie-chicken', 'tunde', 90, -2),
    staffCount('count-3', 'peak-sachet', 'amaka', 235, 0),
    staffCount('count-4', 'peak-sachet', 'tunde', 85, -3),
    staffCount('count-5', 'milo-400g', 'amaka', 230, 0),
  ];

  return {
    shop: {
      name: 'Ngozi Stores',
      ownerName: 'Ngozi Obiora',
      area: 'Ikeja, Lagos',
      phone: '08031112222',
      staffCanChangePrices: true,
      defaultLowStock: 5,
      stockCheckReminder: 'weekly',
    },
    people,
    families,
    items,
    batches,
    sales,
    expenses,
    handovers,
    priceChanges: [],
    customers,
    debtPayments,
    stockChecks: [],
    staffCounts,
    countRequests: [],
  };
}

/**
 * A brand-new shop on this phone: just the person signed in, ready for the first products.
 * (Staff phones fill in from the owner's records once syncing is built.)
 */
export function createEmptyShop(input: { shopName: string; me: { id: string; name: string; role: 'owner' | 'manager' | 'salesperson'; phone?: string } }): ShopData {
  const owner = input.me.role === 'owner';
  return {
    shop: {
      name: input.shopName,
      ownerName: owner ? input.me.name : '',
      area: '',
      phone: owner ? input.me.phone : undefined,
      staffCanChangePrices: true,
      defaultLowStock: 5,
      stockCheckReminder: 'weekly',
    },
    people: [{ id: input.me.id, name: input.me.name, role: input.me.role, active: true, phone: input.me.phone }],
    families: [],
    items: [],
    batches: [],
    sales: [],
    expenses: [],
    handovers: [],
    priceChanges: [],
    customers: [],
    debtPayments: [],
    stockChecks: [],
    staffCounts: [],
    countRequests: [],
  };
}

