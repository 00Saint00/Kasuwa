# Kasuwa

Stock and sales app for Nigerian shopkeepers — React Native (Expo SDK 58) + Supabase.
Product plan: [PLAN.md](PLAN.md). Designs (source of truth for the look): [designs/](designs/).

## Run it

```powershell
npm install
npx expo start          # scan the QR code with Expo Go (Android)
npx expo start --web    # or open in a browser
```

Checks before calling anything done:

```powershell
npm test
npx tsc --noEmit
npx eslint .
```

## Where things live

| Path | What |
|---|---|
| `src/theme/tokens.js` | **All** colours, fonts, type scale, spacing, radius. Tailwind's defaults are replaced, so only these exist. |
| `src/components/ui/` | Shared components: `Button`, `StatTile`, `StatusCard`, `NairaText`, `QuantityStepper`, `BottomTabBar`, `Icon` |
| `src/domain/` | The money and stock rules (cartons/pieces, buying price, profit, split payments, price changes, end of day, stock check), all money in whole kobo, with tests beside each file. No database needed. |
| `src/lib/naira.ts` | `formatNaira` (₦12,500) and `nairaForSpeech` ("12,500 naira" for screen readers) |
| `src/app/` | Expo Router screens. `index.tsx` is the Step 1 component demo for now. |

## Rules the components already follow

- Body text ≥ 16sp, tap targets ≥ 48dp, WCAG AA contrast (ratios noted in `tokens.js`).
- Text on amber is always dark ink — white on amber fails contrast.
- Status is never colour alone: each tone has its own icon and the words say what happened.
- Plain wording: Money made, Money spent, Profit, Stock on shelf is worth, Money missing (never "short").
- Fonts (Baloo 2, Nunito) and icons are bundled, so the app works with no data.
