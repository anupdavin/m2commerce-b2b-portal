# M2Commerce Next Items: Pilot Cap and Qualification Model

Date: 2026-12-24. Role: business pilot and owner. Method: portal money
engine (js/money.js) run against seed quotes at 10/50/100/500 units.
Seed prices carry evidence references; weights, freight, and fees are
labelled demo scenario assumptions in js/seed.js. Results are scenario
outputs, not verified market facts. Unknowns stay labelled.

## Finding 1: fixed fees make small pilots structurally unprofitable

Per-PO fixed fees in seed quotes (inspection + wire + EXW pickup + CHA):
INR 4,850 to 7,950 per order, before freight and duty.

- At 10 units: INR 485 to 795 fixed cost per unit. No product in the
  INR 399-1,499 price band survives this.
- At 100 units: INR 49 to 80 per unit, consuming half or more of the
  INR 100 contribution gate before product cost.
- At 500 units: INR 10 to 16 per unit. Manageable, but 500 units
  breaches the pilot unit cap and usually the cash cap.

Conclusion: the 100-unit cap is survivable only for products with
high contribution headroom and sea/freight-efficient packing. It is
not a neutral safety limit; it selects against most imports.

## Finding 2: scale does not save the current candidate set

Contribution per unit (INR) by quantity, seed scenario:

| Quote | Product | Price | 10 | 50 | 100 | 500 |
|---|---|---:|---:|---:|---:|---:|
| QT-001 | Ice-ball cup, air | 899 | -611 | -108 | -26 | +17 |
| QT-002 | Ice-ball cup, EXW bulky | 899 | -1,035 | -290 | -192 | -124 |
| QT-003 | Ice-ball cup, sea LCL flat-pack | 899 | -549 | -15 | +67 | +120 |
| QT-004 | Cooling-fan stand | 1,349 | -557 | -92 | -12 | +31 |
| QT-005 | Rolling-ball lick bowl | 749 | -775 | -334 | -266 | -227 |
| QT-006 | Wooden book stand | 1,499 | -982 | -391 | -237 | -194 |
| QT-007 | Foldable spice rack | 499 | -1,740 | -1,173 | -1,102 | -1,046 |

- Only QT-003 is positive at the 100-unit cap: +INR 67/unit, margin
  8.8%. It still fails both gates (INR 100 contribution, 25% margin).
- At 500 units QT-003 reaches +INR 120/unit, margin 15.8%. Still
  fails the margin gate. Scale fixes cash contribution, not margin.
- QT-005, QT-006, QT-007 lose money at every quantity. Their problem
  is product price versus landed and domestic cost, not pilot size.
  Kill or reprice; do not spend more research time on them as-is.
- Freight mode is decisive: same ice-ball cup ranges from -INR 192
  (EXW bulky air) to +INR 67 (sea LCL flat-pack) at 100 units. Packing
  density and freight choice matter more than supplier unit price.

## Finding 3: cash cap binds before unit cap for heavier products

Pilot cash at 100 units (incl. IGST and selling costs): QT-003
INR 55,764; QT-001 INR 66,742; QT-005 INR 82,550; QT-004 INR 101,556
(breaches cash cap); QT-006 INR 138,814; QT-007 INR 158,060. A
100-unit pilot is only inside INR 100,000 for light, cheap products.
The aggregate cap therefore forces either fewer units (worse fixed-fee
drag) or cheaper/lighter products (worse contribution headroom).

## Finding 4: hair-clip set must be a bundle, with a hard cost ceiling

Competitor anchors observed 2026-12-23: INR 70/card, INR 150 single
knife clip, INR 199 Chennai combo. A single clip cannot clear an
INR 100 contribution gate after GST, fees, shipping, CAC, and RTO.
Maximum all-in cost budget (landed + domestic + CAC + reserves) to
leave INR 100 contribution, at 18% GST:

- Set price INR 299: net revenue INR 253, cost budget INR 153.
- Set price INR 399: net revenue INR 338, cost budget INR 238.
- Set price INR 499: net revenue INR 423, cost budget INR 323.

Unknown: Alibaba MOQ, unit price, packed weight, freight. Until a
written quote exists, hair-clip viability is unverified. The Reel
tests attention; only a price-bearing test measures willingness to pay.

## Decisions only Davin can make (narrowed to three)

1. Business model: internal procurement tool for own trading, B2B SaaS
   for other sellers, or trading first and productize later.
2. Revenue target: amount, metric (sales/contribution/profit), date.
   Without this, launch success is untestable.
3. Repository privacy: both repos are public with strategy, suppliers,
   gates, and rejections visible. Make private, or accept the leak
   consciously. Gemini handles the code-side email removal; visibility
   is an owner call.

## Work queue I will drive next (no owner input needed)

1. Supplier quote pack: RFQ briefs (EN/ZH, already in portal) prepared
   for the ice-ball cup sea-LCL route and the hair-clip set, with exact
   fields required: tier prices at 50/100/500, MOQ, packed weight and
   carton dimensions, incoterm, lead time, sample cost. No sending
   without Davin approval.
2. Kill list: QT-005, QT-006, QT-007 marked rejected in research state
   with this model as evidence, unless repriced above the band.
3. Gate redesign proposal: contribution gate derived from channel
   costs (marketplace fee, shipping, CAC, RTO) instead of a flat
   INR 100 / 25%, with the maths shown for Davin to approve.
4. Fixed-fee reduction test: consolidate wire/CHA/inspection across a
   multi-SKU PO and model contribution at aggregate 100 units; the cap
   is aggregate, so fee sharing is the legal way to beat Finding 1.
5. Review Gemini pull request against the audit when it lands; verify
   tests, screenshots, and rules evidence before any merge.

## Kill criteria

- If no product reaches positive downside contribution at or under
  100 units / INR 100,000 after written quotes, the import pilot does
  not launch. Capital stays unspent; model or product set changes.
- If hair-clip landed cost exceeds the INR 399-set budget (INR 238
  all-in), the set is content only, not a product.
