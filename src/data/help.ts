/**
 * What the Help screens say (screen 29): short step-by-step guides and plain answers to common questions.
 * Words match the buttons on screen, so people can follow along. `who` keeps owner-only guides from staff.
 */
import type { IconName } from '@/components/ui';

/**
 * WhatsApp number for "Chat with us", in international form without + (e.g. 2348031112222).
 * Null until the support line is set up: the button stays hidden rather than pointing nowhere.
 */
export const SUPPORT_WHATSAPP: string | null = null;
export const SUPPORT_HOURS = 'We answer 8am to 6pm, Monday to Saturday.';

export type Who = 'owner' | 'staff' | 'everyone';

export type Guide = {
  id: string;
  title: string;
  summary: string;
  time: string;
  icon: IconName;
  who: Who;
  steps: string[];
  /** Where "Do it now" goes. */
  start?: string;
};

export const GUIDES: Guide[] = [
  {
    id: 'record-sale',
    title: 'Record a sale',
    summary: 'Find the item, check how many, confirm.',
    time: '3 steps · 20 sec',
    icon: 'cart',
    who: 'everyone',
    start: '/record-sale/find',
    steps: [
      'Tap Record sale. Type a few letters of the item, or tap it in the list. Tap again for one more piece.',
      'Tap View cart. Check how many and the price. Choose how the customer paid: cash, transfer, POS or Pay later.',
      'Tap Confirm sale. The pieces come off your stock straight away.',
    ],
  },
  {
    id: 'add-stock',
    title: 'Add stock',
    summary: 'Cartons to pieces, what you paid, your selling price.',
    time: '4 steps · 1 min',
    icon: 'stock',
    who: 'owner',
    start: '/add-stock/find',
    steps: [
      'Go to Stock and tap Add stock.',
      'Find the product. If it is new, tap Not in the list? Add new product and give it a name.',
      'Say how many cartons (and loose pieces) came in, and what you paid for each carton.',
      'Check the selling price per piece, then tap Save. Kasuwa works out your buying price for you.',
    ],
  },
  {
    id: 'end-of-day',
    title: 'End of day',
    summary: 'Count your cash, type it in, send it to the owner.',
    time: '3 steps · 1 min',
    icon: 'end-of-day',
    who: 'staff',
    start: '/end-of-day',
    steps: [
      'Count the notes and coins in your hand before you start.',
      'Open End of day and type the cash in your hand. Tap Check my count.',
      'Add a note if something happened, then tap Send. The owner sees it and checks it.',
    ],
  },
  {
    id: 'stock-count',
    title: 'Count your stock',
    summary: 'Tick what to count, count the shelf, the owner checks it.',
    time: '3 steps · a few minutes',
    icon: 'clipboard',
    who: 'everyone',
    start: '/stock-check/choose',
    steps: [
      'Choose what to count: tick items, or a whole family, or a button like Low or out.',
      'For each item, count what is on the shelf and type how many pieces you see. Back takes you to the item before.',
      'Finish. Your stock changes only when the owner accepts the count.',
    ],
  },
  {
    id: 'check-handover',
    title: 'Check a handover',
    summary: "Compare your staff's cash with their sales.",
    time: '2 steps · 1 min',
    icon: 'staff',
    who: 'owner',
    start: '/staff',
    steps: [
      'Go to Staff. Under Handovers to check, tap a name.',
      'If the money matches, tap Accept. If it is short, ask which product, then Accept or Flag it to look again tomorrow.',
    ],
  },
  {
    id: 'pay-later',
    title: 'Pay later customers',
    summary: 'Record what they owe, then when they pay.',
    time: '2 steps · 30 sec',
    icon: 'receipt',
    who: 'everyone',
    start: '/customers',
    steps: [
      'When recording a sale, choose Pay later and pick or add the customer.',
      'When they pay, open Who owes you, tap their name and record the payment.',
    ],
  },
];

export type Question = { q: string; a: string; who: Who };

export const QUESTIONS: Question[] = [
  {
    q: 'Does it work without network?',
    a: 'Yes. Everything you record is saved on your phone, so you can keep selling when the network is bad.',
    who: 'everyone',
  },
  {
    q: 'Why did my stock go down?',
    a: 'Every sale takes its pieces off your stock straight away. You do not need to count again after selling.',
    who: 'everyone',
  },
  {
    q: 'What is "buying price"?',
    a: 'What one piece cost you. When you buy the same item at a new price, Kasuwa mixes the old and new prices fairly, so your profit stays true.',
    who: 'owner',
  },
  {
    q: 'How is profit worked out?',
    a: 'Money made from sales, minus what those items cost you, minus shop expenses, minus any stock missing from counts you accepted.',
    who: 'owner',
  },
  {
    q: 'Can my staff see my profit?',
    a: 'No. Salespeople never see buying prices, profit or what other staff sold. A manager sees money only if you switch that on for them.',
    who: 'owner',
  },
  {
    q: 'Can staff delete a sale?',
    a: 'No. Staff can ask you to cancel one, with a reason. Only you can change or cancel a sale, and the change is kept in the history.',
    who: 'everyone',
  },
  {
    q: 'Is End of day a sales target?',
    a: 'No. It only checks that the cash matches what was sold. Someone who sold nothing has nothing missing.',
    who: 'everyone',
  },
  {
    q: 'The cash does not match. What now?',
    a: 'Count again first. If it is still short, add a note saying what happened. The owner sees the difference and decides.',
    who: 'staff',
  },
  {
    q: 'What does "stock missing" mean?',
    a: 'A count found fewer pieces than your records, and you accepted it. It is valued at what you paid and comes off your profit.',
    who: 'owner',
  },
  {
    q: 'Two staff counted different numbers. Which is right?',
    a: 'Kasuwa shows you both, and what your records said when each person counted. Choose one, ask for a recount, or ignore it.',
    who: 'owner',
  },
  {
    q: 'A product has no family. Is that a problem?',
    a: 'No. It is saved under Other. You can still sell it and count it as normal.',
    who: 'owner',
  },
  {
    q: 'Why can I not see how many are left?',
    a: 'Staff see In stock, Running low or Out of stock. Exact numbers are for the owner, so stock counts stay honest.',
    who: 'staff',
  },
];

export const forRole = <T extends { who: Who }>(list: readonly T[], owner: boolean) =>
  list.filter((x) => x.who === 'everyone' || x.who === (owner ? 'owner' : 'staff'));
