# M2Commerce SupplyOS — B2B Supplier Management Prototype

Interactive frontend prototype for **M2Commerce** China-first supplier management, RFQ normalization, exact landed-cost modeling, and pilot budget guardrails.

> **Prototype notice:** Runs 100% locally in the browser (`localStorage` persistence, zero backend connected yet). No private identifiers, tax IDs, emails, or credentials are stored in this repository. Seeded supplier names and `USD/INR 92.9088` indicative rate reference public research records; editable operational assumptions (freight, CAC, packaging, return rate) are clearly flagged as demo scenarios.

## Precision Guarantees
- **Exact micro-unit arithmetic (`js/money.js`):** Uses `BigInt` scaled by `10^6` (`0.0001` cent / `0.000001` INR precision) — zero IEEE-754 floating-point drift.
- **Reconciliation invariant:** Every complete SKU/quote reconciles `Net Revenue ex-GST - Σ(all costs) - Contribution = ₹0.000000`.
- **No double counting / working capital clarity:** Recoverable IGST is separated from Net Economic COGS while STILL counted inside the conservative `₹100,000.000` aggregate pilot cash cap.
- **Hidden leakage caught automatically:** Bank FX spread, wire fee amortization, EXW pickup, volumetric carton surcharge (`L×W×H / 5000`), notional insurance (1.125%), SWS (10% of BCD), RTO reserve, defect buffer, and split-shipment fixed-fee drag.

## Key Modules
1. **Control Tower** — Pilot Cap Guard (`≤ 100` units / `≤ ₹100,000.000` cash incl. IGST), Leakage & Risk Queue, Active Pilot Portfolio Mix.
2. **Suppliers Directory** — China-first channel tags (`1688`, `Alibaba`, `Made-in-China`, `Global Sources`, `AliExpress`, `Taobao`, `Temu`), Marketplace Card vs. Audited Factory identity, compliance document checklists, evidence links.
3. **SKU Catalog & Cost Studio** — Live editable micro-precision landed-cost calculator, paisa-by-paisa waterfall bar, 9-gate qualification matrix, downside stress test, and 10/50/100 unit comparison.
4. **RFQ & Quote Compare** — Apples-to-apples multi-currency / multi-incoterm normalization catching sticker-price traps + copyable **English / 简体中文** RFQ brief generator.
5. **Purchase Orders** — Live aggregate cap guard blocking approval when `> 100` units or `> ₹100,000.000` cash.
6. **Isolated Supplier View** — Toggle between `Buyer Admin` and `Supplier View` to verify strict isolation (zero exposure of retail selling price, margins, CAC, RTO, rival quotes, or pilot budget).
7. **Audit Ledger & Assumptions** — Global FX/customs/shock settings, CSV landed-cost export, JSON backup/restore, Firestore backend blueprint, and append-only audit log.

## Verification
```bash
node tests/money.test.mjs
```
