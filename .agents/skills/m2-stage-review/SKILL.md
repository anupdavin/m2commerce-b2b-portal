---
name: m2-stage-review
description: Review M2Commerce product, sourcing, procurement and pricing decisions across SupplyOS and the roadmap. Use before recommending a supplier, changing a stage status or implementing related features.
---

Read AGENTS.md and BUSINESS-OPERATING-MODEL.md in the current checkout. Follow owner decisions and the existing product selection pipeline. Use the [roadmap](https://github.com/anupdavin/m2commerce-roadmap) for stage definitions and [SupplyOS](https://github.com/anupdavin/m2commerce-b2b-portal) for operational evidence. Check both revisions. If either is inaccessible, identify the missing check.

## Choose the evidence

Use the exact task reference from roadmap tests/task-refs.json. The rows below identify evidence to request, never an assertion of completion. Inspect the stage's full exit criteria in index.html.

| Stage | Roadmap title | SupplyOS area or external record | What to verify |
| --- | --- | --- | --- |
| 3.1 | Product selection & HSN classification | Product record and official directory | Link research 3.1.6 to the SKU and check classification and restrictions independently. |
| 6.1 | Sourcing strategy | Quote comparison | Compare written quotes at equal quantity, currency basis and delivery scope. Flag missing freight. |
| 6.2 | Domestic supplier discovery | Supplier directory | Verify GSTIN and written quotes before comparison. |
| 6.3 | International supplier discovery (China) | Supplier and RFQ records | Match pro forma invoice, sample specification, MOQ and estimated import cost. A listing alone is insufficient. |
| 6.4 | Domestic supplier evaluation | Sample inspection record | Match quality, payment terms and delivered cost to the approved specification. |
| 6.5 | IEC registration | Official registration evidence | Confirm validity externally. Keep identifiers out of public records. |
| 6.6 | Domestic stock procurement | Purchase order and inventory | Inspect receipts before reconciling invoices and booking accepted quantities. |
| 6.7 | Import compliance & supplier approval | Compliance review | Verify product permissions, restrictions and supplier approval independently of price. |
| 6.8 | Import procurement & customs clearance | Purchase order and inventory | Verify Incoterms, freight and human authorization before ordering. Reconcile customs and actual receipts separately. |
| 7.1 | Product catalogue & packaging preparation | SKU and margin calculation | Check labelling and dimensions before pricing. Include fees, returns and CAC. |

## Challenge the decision

1. Identify the customer, stage, profit driver and strongest reason the proposal could fail. Separate dated facts with sources and method from estimates and unknowns. Distinguish browser demo records from verified API or external records.
2. Reconcile net revenue excluding GST less all costs to contribution per unit. Show margin, downside and cash including recoverable GST separately. Never fill missing inputs with zero. Check aggregate exposure across the mix against 100 sellable units and INR 100,000. China first. No spending, contact or orders without human approval.
3. Propose the cheapest test with baseline, sample or duration, metric, cost limit, pass threshold and kill condition. Leave unsupported values unverified. Escalate consequential decisions to Davin.
4. For code, reproduce the failure, add a regression test, make the smallest change and run repository checks. For UI, check keyboard, narrow screens, error and empty states, status meaning and supplier-view confidentiality. Preserve the roadmap flowchart. Verify releases separately.

## Return a review

Record this in an authorized private location only. Keep supplier details, prices, documents, credentials and private links out of the public roadmap.

- Stage and permanent task ID, SKU, source revisions and review date
- Facts and provenance, estimates with assumptions, unknowns
- Contribution, cash exposure, downside and strongest counterargument
- Test, result, remaining blocker and owner decision needed
- Proposed public summary limited to task ID and sanitized finding

Example for 6.3. A listing shows a unit price but lacks a written freight basis. Landed cost and contribution remain unverified. Request an existing freight record from the owner. Leave status unchanged.

Never auto-complete a stage. Require human confirmation before status changes. Record rejected hypotheses in the appropriate research memory without exposing private evidence.

## Check consistency

When both repositories are available, run from either root with both checkout paths in this order.

    node .agents/skills/m2-stage-review/check.mjs ../m2commerce-roadmap ../m2commerce-b2b-portal

Update both copies together. The check validates references and matching files only. It cannot verify business evidence.
