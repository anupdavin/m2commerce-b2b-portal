# M2Commerce UI and Components Audit

Date: 2026-12-24. Auditor role: business pilot and owner (per
BUSINESS-OPERATING-MODEL.md). Scope: m2commerce-b2b-portal (SupplyOS)
UI and components, linked m2commerce-roadmap, live deployments.
Method: code inspection, test and lint runs, live endpoint checks.
Facts, estimates, and unknowns are kept separate. No guesswork.

## Evidence snapshot (measured 2026-12-24)

- Portal code: 7,546 lines across UI, API, functions, and tests.
  Largest files: js/app.js 1,450; js/views.js 1,291; css/styles.css
  1,202; js/seed.js 844; js/money.js 648; js/firestore-repo.js 576.
- Tests: `npm test` green (money precision, local API, Firebase API
  unit tests, emdash check). `npm run lint` green.
- Live: GitHub Pages portal returns HTTP 200; roadmap returns 200.
  Firebase Functions API health endpoint returns 404 (not deployed),
  matching the README statement that the endpoint is not live yet.
- UI patterns counted: 20 innerHTML render sites, 96 inline style
  attributes, 13 confirm() calls, 14 aria attributes, 4 media queries,
  3 !important rules. operations.css is 2 lines (minified blob).
- Research state: 14 products, 0 qualified. Roadmap stage 2.3 of 24.
  Revenue target undefined. Name/trademark clearance open.

## Verdict

The engineering quality of the money engine and security rules is
genuinely strong. The business design around it is inverted: a
precision ledger for a business that has no qualified product, no
channel, no GST/banking completion, and no revenue target. The UI is
a competent internal console, but it optimizes for displaying
precision (2dp/3dp/5dp toggles, micro-unit waterfalls) instead of
forcing the three decisions that create profit: qualify one product,
set a price that clears contribution, and sell it through one channel.
Every improvement below is ranked by profit impact, not polish.

## Critical findings (kill revenue or profit)

### C1. Two sources of truth in the UI
Supply Operations stores suppliers/products/inventory in localStorage
(js/operations.js) while the ledger uses Firestore
(js/firestore-repo.js) and the REST API uses Firestore server-side.
The same supplier can exist in three places with different values.
Business impact: decisions made on stale or divergent records; data
loss on browser clear; no shared truth for a second person or agent.
Fix: one data layer. Operations UI reads/writes Firestore through the
existing repository, or the operations module is removed until it
does. Test: create supplier in UI, read it back via API, same values;
clear localStorage, record survives.

### C2. Precision theatre hides the decision
The topbar offers 2dp/3dp/5dp display precision and the Cost Studio
shows micro-unit waterfalls, while every seeded SKU fails contribution
(test quotes: -INR 48 to -INR 345 per unit; weighted margin -23.7%).
The UI makes failing economics look rigorous instead of alarming.
Fix: Control Tower leads with three numbers only - best contribution
per unit, cash required, days to first sale - each red until a product
qualifies. Precision detail moves one click down. Test: a first-time
viewer can state in 10 seconds whether any product is sellable.

### C3. No revenue or channel surface at all
There is no orders, customers, listings, CAC, or sales component.
The system ends at purchase orders. Profit is created after the PO,
and that half of the business has no instrument. Fix: do not build a
CRM. Add one sales ledger (date, channel, units, price, fees, CAC,
RTO) feeding contribution, only when the first channel is chosen.
Until then, label the portal honestly: procurement prototype.

### C4. Public exposure of strategy and identity
Both repositories and both Pages sites are public. Supplier names,
seed economics, margin gates, pilot caps, research rejections, and a
hardcoded personal email in firestore.rules are world-readable.
Business impact: competitors free-ride on research; targeted phishing
and account attacks against the named admin. Fix: move strategy,
research, and economics to private repos; keep only a sanitized public
roadmap if needed; remove the hardcoded email from rules in favor of a
custom claim or config document. Test: unauthenticated fetch of every
public URL contains no supplier, margin, cap, or personal data.

### C5. API built, not deployed, single shared key
The Firebase API returns 404 live. When deployed, one shared bearer
key is the whole security model for supplier/product/inventory writes,
with no per-client scope, rate limit, or audit identity. Fix: deploy
only when a real integration needs it; then per-client keys, scopes,
rate limits, and request logging. Do not deploy to feel finished.

## High findings (slow or mislead decisions)

### H1. Auth gate blocks evaluation, pending state dead-ends
Every visitor hits Google sign-in, then pending approval with no
expected wait, no contact path, and no read-only demo. For a B2B
product this kills trials; for an internal tool it is fine. The UI
cannot decide which business it is (see operating model question 1).
Fix: decide internal vs SaaS. Internal: keep gate, add admin contact.
SaaS: sandbox demo with seed data, no sign-in.

### H2. Native confirm() for destructive and financial actions
13 confirm() dialogs guard actions including PO approval and seed
reset. They cannot show amounts, cap impact, or typed confirmation,
and they train click-through. Fix: in-app confirmation showing units,
cash, cap headroom before/after, and irreversibility. Test: approving
a PO that breaches cap is impossible, not just warned.

### H3. Accessibility gaps
Only 14 aria attributes across 52 buttons, 69 inputs, 20 selects.
Focus outline is removed on inputs (styles.css:591-592) with no
visible replacement verified; no prefers-reduced-motion or dark-mode
handling; body text 14px with many 11-12px labels; status conveyed by
color dots and badges. Drawer has Escape and initial focus, but no
focus trap or focus return verified. Fix: visible focus rings,
aria-labels on icon buttons and meters, status text beside color,
focus trap in drawer, minimum 12px functional text. Test: full
keyboard-only pass and screen-reader smoke test per view.

### H4. Mobile is an afterthought
4 media queries for a data-dense console; tables and the 248px sidebar
collapse to an overlay, but dense grids, drawers, and the operations
hero (28px heading, 4-column stats) will squeeze. Unknown: no device
screenshots were captured in this audit; treat mobile quality as
unverified. Fix: screenshot tests at 320/390/1280px in CI, as the
roadmap already requires for itself. Test: no horizontal overflow,
primary action reachable one-handed.

### H5. Inline styles and minified CSS block iteration
96 inline style attributes plus a 2-line minified operations.css mean
design changes are search-and-replace archaeology. Two visual systems
coexist: ledger (styles.css) and operations hero gradient
(operations.css). Fix: extract inline styles to classes, unminify
operations.css into the same token system, one component library.
This is maintenance cost, not user value; schedule after C1-C3.

### H6. Seed data masquerades as business state
Six seeded SKUs with test selling prices, demo FX notes, and a reset-
to-seed button sit in the same UI as real records, distinguished only
by notes. An agent or partner can mistake scenario prices for market
prices. Fix: persistent DEMO watermark/banner while seed data is
present; seed records visually distinct; one-click purge before real
data entry. Test: no seed value can appear in an export without a
demo flag.

### H7. CI tests less than local
Pages workflow runs emdash, money tests, and syntax checks on 5 files;
it does not run the API tests, functions tests, or full lint that pass
locally. A breaking API change can deploy green. Fix: CI runs
`npm test` and `npm run lint` exactly as local, plus a post-deploy
smoke check of the live URL. Test: deliberately failing API test
blocks deployment.

## Medium findings

- M1. FX ticker shows indicative demo rates (USD/INR, CNY/INR) in the
  topbar with the same visual authority as real data. Date and source
  belong beside the numbers; stale FX silently corrupts every margin.
- M2. Export CSV is topbar-primary while the decisions it feeds are
  undefined. Demote until a consumer of the export exists.
- M3. Role preview (Buyer Admin / Supplier View) is a good control,
  but supplier isolation must be verified by test at the rules layer,
  not by preview. Add rules tests for cross-supplier reads.
- M4. app.js (1,450 lines) and views.js (1,291) mix routing, state,
  rendering, and event handling; 5 addEventListener sites with heavy
  delegation and innerHTML re-rendering risk lost input state on
  re-render (unverified; needs a typing-during-refresh test).
- M5. No loading, empty, or error states audited per view; Firestore
  errors surface as toasts. Each view needs designed empty/error
  states with next action, especially first-run with zero products.
- M6. Google Fonts is an external dependency for an internal ledger;
  self-host or use system fonts to remove a privacy and availability
  dependency. Minor.
- M7. Roadmap UI: strong stage discipline, but progress is
  localStorage per browser, so the shared truth of stage status can
  diverge between people and agents. Same C1 disease, second patient.

## What is genuinely good (keep)

- Money engine: BigInt micro-units, reconciliation to zero drift,
  IGST cash vs economic cost separation. This is real rigor.
- Cap guard enforced in UI and logic, aggregate across SKUs.
- Supplier view suppresses margin, CAC, rival quotes, pilot budget.
- Firestore rules and security spec show adversarial thinking.
- Tests exist and pass; README honestly labels prototype limits.
- Roadmap permanent task IDs and status semantics are disciplined.

## Recommended sequence (profit order, test-driven)

1. Decide business model and revenue target (owner decision; blocks
   H1, C3). Metric: written target with date.
2. Privacy fix C4 (private repos, remove hardcoded email). Cost: hours.
   Test: unauthenticated exposure scan clean.
3. Qualify one product with written quote and positive downside
   contribution. The portal's job is only to record this. Metric:
   contribution per unit above gate at pilot quantity.
4. Unify data layer C1 and demo-data separation H6 before any real
   record is entered. Test: UI-to-API round trip, seed purge.
5. Control Tower decision redesign C2 and confirmation dialogs H2.
   Test: 10-second comprehension, cap breach impossible.
6. CI parity H7 and screenshot tests H4. Test: red build blocks deploy.
7. Accessibility pass H3. Test: keyboard-only completion of core flows.
8. Only then: deploy API with per-client keys (C5) when an integration
   exists, and add the sales ledger (C3) when a channel exists.

## Explicitly do not build now

- New dashboards, charts, or precision displays.
- Marketplace, Alibaba, or IndiaMART integrations.
- Multi-tenant SaaS features before the model decision.
- More research discovery volume; qualification data is the constraint.
- Visual rebrand while name clearance is open.

## Unknowns (unverified in this audit)

- Mobile rendering quality (no device screenshots captured).
- Firestore rules behavior under cross-supplier attack (no rules tests run).
- Live data contents behind auth (not accessed).
- Real supplier MOQ/price for the hair-clip set; channel CAC and RTO
  for any product; fixed import cost per unit at 100 vs 500 units.
