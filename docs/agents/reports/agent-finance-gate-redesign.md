# Finance Agent: Qualification Gate Redesign from Channel Costs

Date: 2026-12-24. Agent: Finance (M2Commerce agentic pipeline).
Task: replace flat INR 100 contribution / 25% margin gate with a gate
derived from channel costs. No invented market data: every input is
sourced from portal seed settings, labelled estimate, or unknown.

## Inputs and their status

From js/seed.js INITIAL_SETTINGS (demo scenario defaults, not verified
market rates; replace with contracted channel rates before ordering):

- Output GST 18%; marketplace fee 14.5% of selling price + INR 25
  fixed; payment gateway 2%; RTO rate 12%; reverse shipping INR 65;
  defect rate 2% (excluded below, it scales with landed cost).
- Stress shocks: FX +4%, freight +15%, selling price -10%, CAC +25%,
  RTO +5 percentage points.
- Current gates: max 100 units, max INR 100,000 cash, min contribution
  INR 100, min margin 25%, price band INR 399-1,499.

Estimates (seed SKU ranges, unverified): packaging INR 26-55
(model uses 35), forward delivery INR 74-118 (model uses 85),
CAC INR 75-140 in seed SKUs (model scenarios 0/75/125/200).
Unknown: actual marketplace fee slab by category, actual CAC by
channel, actual RTO by product, return resale recovery, GST rate by
HSN. All must be measured or contracted before a pilot order.

Method: net revenue = price / 1.18. Marketplace fee and gateway are
percentages of gross price, per portal money engine (js/money.js).
RTO reserve = 12% x (delivery 85 + reverse 65 + packaging 35)
= INR 22.2/unit. Contribution = net revenue - landed economic cost
- channel costs - CAC - reserves.

## Channel cost stack by price point (INR/unit)

| Price | Net rev ex-GST | Mkt fee | Gateway | Pack+ship | RTO res. | Channel ex-CAC | % of net rev | Left for landed+contrib |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 399 | 338 | 83 | 8 | 120 | 22 | 233 | 68.9% | 105 |
| 699 | 592 | 126 | 14 | 120 | 22 | 283 | 47.7% | 310 |
| 899 | 762 | 155 | 18 | 120 | 22 | 316 | 41.4% | 446 |
| 1,299 | 1,101 | 213 | 26 | 120 | 22 | 382 | 34.7% | 719 |
| 1,499 | 1,270 | 242 | 30 | 120 | 22 | 415 | 32.6% | 856 |

Finding: fixed domestic costs (packaging, shipping, RTO, fixed fee)
make low prices structurally hostile on a marketplace channel. At
INR 399, channel costs consume 69% of net revenue before product
cost or CAC. At INR 1,499 they consume 33%. A flat contribution gate
cannot express this; a flat margin gate over-penalizes high prices.

## CAC scenarios: maximum landed cost that still qualifies

Maximum landed economic cost per unit (INR) after channel costs and
CAC, leaving the stated contribution:

| Price | CAC 0, contrib 100 | CAC 75, contrib 100 | CAC 125, contrib 100 | CAC 200, contrib 100 |
|---:|---:|---:|---:|---:|
| 399 | 5 | -70 | -120 | -195 |
| 699 | 210 | 135 | 85 | 10 |
| 899 | 346 | 271 | 221 | 146 |
| 1,299 | 619 | 544 | 494 | 419 |
| 1,499 | 756 | 681 | 631 | 556 |

Reading: at INR 399 on a marketplace, even free product barely
leaves INR 100 once CAC reaches 75. INR 399 products qualify only
with near-zero CAC (organic/direct) and very cheap landed cost.
At INR 899 with CAC 125, landed cost must be at or under INR 221 to
keep INR 100 contribution. The ice-ball cup sea-LCL scenario landed
near INR 298 economic cost, hence its +INR 67 contribution: close,
not qualified.

## Why the old gate is wrong

- Flat INR 100 is 29.6% of net revenue at INR 399 but only 7.9% at
  INR 1,499. It is hardest where products are cheapest.
- Flat 25% margin demands INR 85 at INR 399 and INR 318 at INR 1,499.
  No seed candidate reaches 25% at any quantity modelled; the best
  (ice-ball sea LCL, 500 units) reaches 15.8%. A gate nothing can
  pass is not a gate, it is a shutdown with extra steps.
- Neither number references sell-through risk. Pilot cash positivity
  depends on unsold inventory: at 70% sell-through, each sold unit
  must carry 0.43 x landed cost of unsold units; at 85%, 0.18 x.
  For landed cost INR 250, that is INR 107 or INR 44 per sold unit
  respectively, before any profit.

## Recommended gate formula

A product qualifies for pilot only if ALL hold, computed in the
portal money engine with contracted (not demo) channel inputs:

1. Downside contribution > 0 under seed stress shocks (FX +4%,
   freight +15%, price -10%, CAC +25%, RTO +5pp).
2. Base contribution >= max(INR 75, 15% of net revenue ex-GST).
   At price points: 399 -> 75; 699 -> 89; 899 -> 114;
   1,299 -> 165; 1,499 -> 191. The 15% term approximates covering
   unsold landed cost at 70% sell-through when landed cost is at
   most about 35% of net revenue; the INR 75 floor covers fixed-fee
   drag and handling on cheap items.
3. Pilot cash (incl. recoverable IGST and selling costs) <=
   INR 100,000 and units <= 100 aggregate, unchanged.
4. Cash recovery test: at 70% sell-through, cash collected net of
   channel fees >= 80% of pilot cash outlay (Stage B target).
5. Price floor by channel: marketplace listings below INR 699
   require CAC evidence near zero; otherwise minimum price INR 699.
   Direct/organic channel may use INR 399 bundles if CAC is measured,
   not assumed.

Worked check, ice-ball cup sea LCL at INR 899, 100 units: base
contribution +INR 67 < required INR 114, fails gate 2; downside
contribution must be computed from written quote inputs before any
order. Correct outcome: not qualified yet, negotiate freight/price
or raise price with demand evidence. Hair-clip set at INR 399:
required contribution INR 75, so all-in landed plus domestic plus
CAC budget is net 338 - 75 = INR 263, and channel stack alone is
INR 233 ex-CAC on marketplace, leaving INR 30 for landed plus CAC.
Conclusion: hair-clip set cannot qualify on marketplace at INR 399;
it needs direct/organic CAC, a higher set price, or both. This is a
channel decision, not a product verdict.

## Sensitivity and unknowns

- If actual marketplace fee is 10% not 14.5%, INR 899 channel cost
  falls by about INR 40/unit and several candidates re-open. Fee slab
  by category is the single highest-value unknown to verify.
- If CAC is truly zero (organic Tamil demand), INR 399-699 products
  become viable. CAC must be measured with a price-bearing test;
  assuming zero is guesswork and banned.
- Packaging/shipping held flat across prices in this model; heavier
  high-price products will cost more. Per-SKU inputs replace the
  profile at qualification time.
- GST rate varies by HSN; 18% is a seed default, unverified per SKU.

## Decision needed from Davin

Approve the gate formula above (max(INR 75, 15% of net revenue),
downside > 0, cash and recovery tests, INR 699 marketplace price
floor), or choose a different risk appetite: 85% sell-through
assumption lowers the margin term to about 10% of net revenue;
50% raises it to about 25%, which is the old gate in disguise.
Recommendation: approve as written; revisit after first pilot data.
