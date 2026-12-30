# Ṣówóná — product plan

Source: [docs/design-brief-and-build-plan.pdf](docs/design-brief-and-build-plan.pdf) (25 Nov 2026).
Designs (source of truth for the look): [designs/](designs/).

**The "Decisions after the brief" section below overrides the PDF wherever they disagree.**

## Decisions after the brief (override the PDF)

1. **Split payments.** A sale can have several payment lines (cash / transfer / POS). `sales.payment_type`
   becomes a `sale_payments` table. Confirm is disabled until the lines add up to the total.
2. **Staff price changes, no lowest price.** There is no minimum or "lowest price" per item. Whenever a
   salesperson lowers a price they must pick a reason (Bargained, Regular customer, Bought many, Damaged item,
   Other), and the owner sees every change with how much less it came to (Price changes list, sale detail,
   handover). Owners can change prices without a reason; selling below the buying price warns the owner.
   Raising a price needs no reason.
3. **Plain wording** for older users: "Buying price", "Selling price", "Money spent", "Money made", "Profit",
   "Stock on shelf is worth", "Money missing". Never "short", "cost of goods", "If all sells" or "Spent on stock".
4. **Each sale line stores selling price AND cost at the time of sale.** Profit uses weighted average cost.
   Price changes are kept in a history table (`price_history`).
6. **Staff see and fix their own sales.** Today lists every sale the salesperson made today. They can fix
   their own sale (quantity, take an item off, price, how they paid) on the same day until they send their end
   of day, with a reason; stock moves by the difference. New items are a new sale. Every fix keeps the old
   version and the owner sees who, when, why and what changed ("Edited" in the Sales log). Staff can't delete:
   they ask the owner to void, the request shows on the owner's Home, and only the owner voids.
   Once the end of day is sent, those sales are locked for the salesperson and the owner can't unlock them;
   the owner fixes any later mistake themselves (logged). Revisit an "unlock" only if real users ask for it.
7. **Handover check before the stock count exists.** Until the closing stock count is built, "expected" is what
   was recorded as sold, so the check catches cash and transfers not handed over. "Which product?" (stock that left
   the shelf without a sale) switches on with the stock count. A salesperson can send more than one end of day in
   a day; each covers only the sales since the last one.
5. **Staff joining.** Staff can join from their own phone with the number the owner added (OTP), or log in with
   a 4-digit PIN on a shared phone.

8. **Staff access (28 Dec 2026).** The owner's staff list decides who gets in: turning someone off, or making them a
   manager, changes the database rules as soon as it syncs. Managers add stock, set prices, do stock checks and
   decide on staff counts. Buying prices, profit and everyone's sales show only if the owner switches that on.
   Handovers, staff, expenses and cancelling sales stay with the owner.
9. **PIN login on a shared phone is parked (28 Dec 2026).** Staff join on their own phone with a code. The PIN
   box is hidden (29 Dec 2026) until that sign-in is built, and the join code shows as soon as a new person is saved.
10. **Selling whole cartons (28 Dec 2026).** What was paid for a carton, the price of a piece and the price of a carton
    are three separate prices the shop types itself. None is worked out from or suggested by another. Stock is always
    counted in pieces.
11. **The name is Ṣówóná (28 Dec 2026).** It was Kasuwa, but a Nigerian shop app called Kasuwa 360 already exists. Always written
    with its marks where people see it. Plain `sowona` only where marks are not allowed (app ID, web address).
12. **Staff can sign in with a phone number, with no text (29 Dec 2026).** Texts to Nigeria cost too much for sign-up
    codes. The owner's join code is the proof instead: it works once, for 7 days. Forgotten password: the owner makes
    a new code and they join again, which removes the old login. A code can never touch a login used in another
    shop. Owners sign up with email, because nobody else can vouch for them.
13. **Selling a few together, "3 for ₦100" (30 Dec 2026).** One optional group price on any product, typed by the shop
    and separate from the piece and carton prices. Nobody is moved onto it automatically: the seller taps it.
    If the owner hasn't set one, the seller types it in the cart, under the shop's "staff can change prices" rule, and
    the owner sees it as a price change. It is
    saved as a pack line with the word `group`, so the money is exact and stock stays in pieces.
    The app fills in what this shop last sold that many for (30 Dec 2026): a repeat of their own typing, not a price
    suggestion, never shared between shops. The owner's saved price comes first.
14. **PIN and fingerprint open the app on one phone (30 Dec 2026).** Optional, offered once after signing in. Not the
    password: that is still typed once on each phone. 4 numbers, asked on opening and after 5 minutes away; 5 wrong
    tries and only the password will do. Fingerprint is off until they say yes. This is separate from decision 9.

## What it is

A mobile stock and sales app for Nigerian shopkeepers. Two questions: how much will I make if I sell this stock,
and is my staff handing over all my money? Positioning: "Know your money. Know your stock. Know your staff."
First-screen promise: "Only you see your money."

**User:** "Mama Ngozi", 35–55, provisions/cosmetics/fashion/food shop, 0–3 staff, mid-range Android, lives on
WhatsApp. Design test: if she has to ask what a button does, the design has failed. One main action per screen.

## Roles

Owner, Manager, Salesperson. App starts in owner-only mode (no Staff tab, no handover); staff mode switches on
when the first staff member is added. Staff never see cost prices, profit, money spent, stock worth, shop-wide
totals or other staff's data — enforced in Supabase (RLS + staff views without cost columns), not just hidden.

| Capability | Owner | Manager | Salesperson |
|---|---|---|---|
| Add/edit stock, set prices | Yes | Yes | No |
| See buying prices, profit, stock worth | Yes | Optional (owner decides) | No |
| Record sales / see own day total | Yes | Yes | Yes |
| Submit end of day | No | Yes | Yes |
| Confirm closing stock count | Yes | Yes | No |
| See reconciliation | Yes | Optional | No |
| Add/remove staff | Yes | No | No |
| Edit/void a sale | Yes (reason, logged) | Request only | Request only |

## MVP

1. Stock entry — type-ahead over a 300–500 item starter catalogue; families → variants; carton/pack → pieces.
2. Record a sale — search own stock, tap variant, quantity, price fills in; staff price cuts need a reason; offline.
3. Shop expenses — Transport, Rent, Light and fuel, Salary, Shop supplies, Other.
4. Home dashboard — Today / Week / Month / Quarter; tap any figure for its breakdown.
5. Best and slow sellers — per variant, by family, stock not selling in naira.
6. Low-stock alerts — "warn me at" per item.
7. Stock check — any time; weekly reminder for owner-only shops.
8. Staff mode — PIN/own phone, end-of-day cash handover, reconciliation, "Which product?" prompt, monthly report.
9. Safe records — staff can't edit/delete sales; owner edits/voids need a reason and are logged.
10. Push notifications; 11. Monthly summary shareable as an image.

End of day is a cash handover, never a sales target. Staff are never ranked by sales. "No sales today" is grey.

## Fixed design constraints

Android first, 360 × 800 dp, must fit 320 dp. Body ≥ 16sp, key numbers 24–34sp. Tap targets ≥ 48 dp. WCAG AA
(readable in sunlight). Record a sale in 3 taps after search. Naira as `₦12,500` (no kobo unless needed).
Status: green = matches, amber = check, red = missing, grey = neutral — always icon + words. Calm offline banner
+ "Saved on your phone. Will send when there's network." Light theme first.

## Screens (see designs/)

- 01 Style sheet. 02 Getting in & Home (1–8 + shared states). 03 Stock (9–14). 04 Sales & shop expenses (15–21).
- 05 Staff & More (22–29). 06 Salesperson (30–32). 07 Staff on own phone, stock sheet, quick add, split payment
  (33–50). 08 Price changes and discounts (51–55).

Owner tabs: Home, Stock, Sales, Staff, More (Staff hidden in owner-only mode). Salesperson tabs: Today, End of day.

Shared components: product search row, cartons/pieces stepper, naira input, stat tile, status card, period tabs,
filter chips, bottom tab bar (5 / 4 / 2 tab), Record sale button, bottom sheet, toast. States: offline banner,
saved-will-sync, loading skeleton, error with retry, empty state, confirm dialog, "Only the owner can see this".

## Data model (Supabase)

Shared catalogue: `product_families`, `products`. Everything else is per shop and locked with RLS:
`shops`, `staff` (role, pin_hash, phone, active), `shop_items` (buying price = weighted average cost,
selling_price, min_price, stock_qty, low_stock_level), `stock_batches`, `sales` (client_id for offline
de-dupe, synced_at), `sale_lines` (qty, unit_price, **unit_cost at time of sale**, list_price, price_change_reason,
below_min_flag), **`sale_payments`** (sale_id, method, amount), **`price_history`**, `expenses`, `stock_checks`,
`stock_counts`, `stock_adjustments`, `day_closes`, `audit_log`.

Derived (views/functions, not stored): money spent, stock on shelf is worth, profit = money made − cost of
items sold − shop expenses, best/slow sellers, monthly staff report. Search: `pg_trgm`.
Never commit keys or secrets; use Expo environment config.

## Stack

Expo (managed) + TypeScript + Expo Router · NativeWind · TanStack Query · offline DB (WatermelonDB vs PowerSync —
spike first) · Supabase (Postgres, phone OTP, RLS, Edge Functions) · Expo Notifications · EAS Build/Update.

## Phases

1. Design (done in pen.dev). 2. **Foundations** — Expo project, tokens, shared components ← *Step 1 is here*;
then navigation, Supabase schema/RLS, OTP + PIN. 3. Stock. 4. Sales (offline). 5. Staff and reconciliation.
6. Insights. 7. Pilot (5–10 shops). 8. Play Store launch.

## Open questions (from the brief)

Pricing; who does the stock check in staff shops; managers seeing buying prices by
default; WatermelonDB vs PowerSync; starter catalogue source; expense categories.
