# M2Commerce SupplyOS: B2B Supplier & Operations Prototype

Interactive operations portal for managing suppliers, product records, RFQs, purchase orders, inventory, landed costs, and external-system integration.

> **Prototype notice:** The browser operations UI still stores its demo records in localStorage and does not automatically sync with the REST API. The deployed REST API uses Firestore, but this does not turn the browser prototype into a shared, multi-user application. Keep API credentials on trusted server-side systems, never in browser code.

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

The Firebase HTTP Function `api` serves `/api/v1` and uses the existing named Firestore database in project `fourth-span-kdtd0`. API key authentication is backed by Firebase Secret Manager (`M2C_API_KEY`). The public health and OpenAPI endpoints do not require a key; supplier, product, and inventory routes require `Authorization: Bearer <key>`.

The API exposes supplier sourcing records and a limited product-catalog projection. It intentionally omits SKU costs, selling price, CAC, RTO and other unit-economics fields, as well as internal supplier notes, documents and scorecards. Creating a product also creates its initial inventory document. Alibaba and IndiaMART remain sourcing references, not connected marketplace integrations.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Public function and API-key configuration check |
| GET | `/api/v1/openapi.json` | Public OpenAPI 3.1 document |
| GET, POST | `/api/v1/suppliers` | List or create approved supplier records |
| GET, PATCH | `/api/v1/suppliers/{id}` | Read or update approved supplier fields |
| GET, POST | `/api/v1/products` | List or create product catalog records |
| GET, PATCH | `/api/v1/products/{id}` | Read or update safe catalog fields only |
| GET | `/api/v1/inventory` | List inventory records |
| GET, PATCH | `/api/v1/inventory/{sku}` | Read or update non-negative stock counts |

After deployment, the expected base URL is `https://us-central1-fourth-span-kdtd0.cloudfunctions.net/api/api/v1`. This endpoint is not live yet. Example:

```bash
curl -H "Authorization: Bearer $M2C_API_KEY" \
  https://us-central1-fourth-span-kdtd0.cloudfunctions.net/api/api/v1/suppliers
```

### Firebase Functions deployment

Requires Node.js 22, Firebase CLI access to `fourth-span-kdtd0`, an API key set as the `M2C_API_KEY` Firebase secret, and the Firebase project on the Blaze plan for production Functions deployment. Deploy only the API function with:

```bash
npm --prefix functions ci
firebase functions:secrets:set M2C_API_KEY
firebase deploy --only functions:api
```

The deploy configuration does not deploy or replace Firestore rules. The function uses the Firestore server client with the configured named database ID and Application Default Credentials; it does not use the Admin SDK's preview named-database API. The default function region is `us-central1`, chosen to align with a typical North America multi-region Firestore database; verify actual database location before production traffic.

### Local JSON development starter

`npm run api` still starts the original standalone API on port `4174`, backed by a local JSON file. That local mode is not connected to Firestore and should be used only for development. Set a long random `API_KEY`; `DATA_FILE` can move the file outside the repository. `API_CORS_ORIGIN` supports one exact trusted origin if browser access is deliberately enabled. Do not commit or embed credentials in browser code.

**Production operations:** Keep the API key private and rotate it if disclosed. This API uses one shared bearer credential and a single key-authenticated access scope; apply client-side request controls at the integration layer and monitor Cloud Functions/Firestore usage. Browser-local records remain separate. Marketplace provider API access and permissions require a separate setup.

## Tests

```bash
npm test
```
