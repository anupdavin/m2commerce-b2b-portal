# M2Commerce SupplyOS: B2B Supplier & Operations Prototype

Interactive operations portal for managing suppliers, product records, RFQs, purchase orders, inventory, landed costs, and external-system integration.

> **Prototype notice:** The browser UI stores operational demo state in localStorage; it is not shared with the API service or other users. The API starter has separate JSON-file persistence. Do not enter confidential supplier, customer, tax, or credential data into this prototype. The API is a development foundation, not a production-ready multi-user system.

## Supplier sourcing coverage

Supplier records can be tagged with channels such as **Alibaba**, **IndiaMART**, 1688, Made-in-China, Global Sources, AliExpress, Taobao, Temu, and Direct / Other. Alibaba and IndiaMART are supplier-discovery references only: the application does not scrape listings or access marketplace accounts. Any direct marketplace integration requires separately approved API access, credentials, scopes, and compliance with provider terms.

## Supply Operations workspace

Open `index.html` using a local static server. Choose **Supply Operations** in the buyer navigation, then use Overview, Suppliers, Products, Inventory, and API & integrations. The workspace provides supplier/product entry, supplier source references, searchable directories, editable on-hand/reserved/reorder stock levels, low-stock status, CSV inventory export, and an API setup page. Browser prototype records are stored in localStorage.

Existing RFQ, purchase, and unit-economics features remain available:

1. **Control Tower:** Pilot Cap Guard (`≤ 100` units / `≤ ₹100,000.000` cash incl. IGST), Leakage & Risk Queue, Active Pilot Portfolio Mix.
2. **Suppliers Directory:** Supplier channels, factory vs marketplace identity, compliance checklists, and evidence links.
3. **SKU Catalog & Cost Studio:** Live editable micro-precision landed-cost calculator, cost waterfall, 9-gate qualification matrix, downside stress test, and 10/50/100 unit comparison.
4. **RFQ & Quote Compare:** Multi-currency / multi-incoterm normalization and English / 简体中文 RFQ brief generator.
5. **Purchase Orders:** Aggregate pilot guardrails.
6. **Isolated Supplier View:** Buyer Admin / Supplier View preview to check suppression of buyer-sensitive margin, CAC, rival quote, and pilot budget information.
7. **Audit Ledger & Assumptions:** FX/customs assumptions, landed-cost CSV export, JSON backup, and audit log.

## Precision guarantees

- `js/money.js` uses `BigInt` scaled by `10^6` (`0.0001` cent / `0.000001` INR precision), avoiding IEEE-754 float drift.
- Every complete SKU/quote reconciles `Net Revenue ex-GST - Σ(all costs) - Contribution = ₹0.000000`.
- Recoverable IGST is separated from Net Economic COGS but counted in the conservative pilot cash cap.
- Cost calculations include FX spread, wire fee, EXW pickup, volumetric freight, insurance, customs charges, RTO reserve, defect buffer, and split-shipment fee drag.

## REST API

The API starter exposes JSON endpoints under `/api/v1` for supplier and product list/create/read/update, inventory list/read/update, a health check, and its OpenAPI 3.1 document at `/api/v1/openapi.json`. Requests use a bearer API key, and initial persistence uses a JSON file. The API does **not** currently synchronize with browser localStorage.

### Run locally

Requires Node.js 20 or later. Set a long random API key and start the API service:

```bash
API_KEY='replace-with-a-long-random-secret' npm run api
```

The service listens on port `4174`. On first startup it seeds `data/store.json` from the current demo suppliers and products. Protected routes return an error when `API_KEY` is unset. Never put an API key in browser JavaScript or commit a real key. Configure `DATA_FILE` to keep the data file outside the repository. Configure `API_CORS_ORIGIN` to one exact trusted origin only if cross-origin browser access is required; leave it unset for server-to-server integrations.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Public health/status check |
| GET | `/api/v1/openapi.json` | OpenAPI schema |
| GET, POST | `/api/v1/suppliers` | List or create suppliers |
| GET, PATCH | `/api/v1/suppliers/{id}` | Read or update a supplier |
| GET, POST | `/api/v1/products` | List or create products |
| GET, PATCH | `/api/v1/products/{id}` | Read or update a product |
| GET | `/api/v1/inventory` | List stock records |
| GET, PATCH | `/api/v1/inventory/{sku}` | Read or update stock counts |

Example:

```bash
curl -H "Authorization: Bearer $API_KEY" http://localhost:4174/api/v1/suppliers
```

**Production requirements:** Before production use, replace JSON-file storage with a database and add scoped service identities/roles, rate limits, request audit, key rotation, backups, monitoring, and HTTPS at the deployment ingress. GitHub Pages can host the static UI but not this API; deploy the API separately and connect approved external systems to its HTTPS base URL. Marketplace provider API access and permissions remain a separate setup.

## Tests

```bash
npm test
```
