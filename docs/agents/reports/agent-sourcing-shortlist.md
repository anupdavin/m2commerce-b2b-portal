# Sourcing Agent Report: Supplier Shortlist for RFQ Approval

Date: 2026-12-24. Agent: Sourcing (isolated, no supplier contact, no
login, no spend). Inputs: agent-pipeline-design.md, rfq-quote-pack.md.
Method: web search and live page opens on 2026-12-24. Alibaba product
pages returned no readable text via fetch; that gap is recorded, not
filled by guessing.

## Decision this enables

Davin approves or rejects supplier names below. Only approved names
receive the prepared RFQ (EN/ZH). No RFQ has been sent.

## A. Collapsible 325ml ice-ball maker cup (sea LCL flat-pack)

| # | Supplier | Platform | Listed price | MOQ | Location | Evidence |
|---|---|---|---|---|---|---|
| A1 | Coolnice (factory-direct OEM/ODM silicone drinkware) | Own site | null (not shown) | "low MOQ" claimed, number null | null | Exact product page opened 2026-12-24: https://www.coolnicemfg.com/product/collapsible-silicone-ice-ball-maker-cup/ |
| A2 | Shenzhen Kingod Silicone Products Co., Ltd. | Made-in-China | null | null | Shenzhen, Guangdong, CN | Seed supplier SUP-CN-004 in portal; listing page http://www.made-in-china.com/factory/collapsible-cup.html (search result 2026-12-24) |
| A3 | Shenzhen Wq Silicone Rubber Products Co., Ltd. | Accio/Alibaba aggregation | US$2.03-2.29 | 1 piece | Shenzhen (from name, unverified) | Adjacent product "2 in 1 Ice Maker Cube Mold With Lid Shrinkable... Foldable Ice Bucket Cup", search 2026-12-24, https://www.accio.com/plp/silicone-ice-cube-cup-mold |
| A4 | Guangzhou Raybin Homewares Co., Ltd. | Alibaba via Accio | US$0.25-3.21 across silicone molds | 50-1,000 pcs by product | Guangzhou, CN | Adjacent silicone ice molds, not exact cup; 9 yrs, 4.8/5, reorder 26-33% per aggregator, search 2026-12-24 |
| A5 | Hangzhou Zhaishang Household Supplies Co., Ltd. | Accio/Alibaba aggregation | US$1.41-1.78 | 1,000 pieces | Hangzhou (from name, unverified) | Exact-adjacent "2 in 1 Foldable Silicone Ice Bottle... Ice Ball Maker Cup", 2,372 sold per aggregator, search 2026-12-24 |

Facts: A1 page confirms exact product form (collapsible cup, straw,
lid, OEM/ODM, custom color/logo/packaging) and claims FDA/RoHS/ISO
9001, 3,000 sqm factory. Claims are supplier-stated, unverified.
A5 MOQ 1,000 breaches the 100-unit pilot cap as listed; include only
to negotiate trial batch or as price benchmark. A3/A4 are adjacent
products, not the exact 325ml cup; exact-match status unverified.

Unknowns for all: tier prices at 50/100/500, packed weight, carton
dimensions, flat-pack dimensions, sample cost, lead time, food-contact
certification documents, incoterm. All null until written quote.

Recommendation: approve A1, A2, A3 for RFQ; A4 as backup; A5 benchmark
only unless trial batch is offered.

## B. Quirky 4-piece hair-clip set (knife, cleaver, scissors, bulb)

Reference: https://www.alibaba.com/x/19JnR6?ck=pdp (Davin-supplied).
Fetch on 2026-12-24 returned no readable text, so seller name, price,
and MOQ from that page are null in this report. Prior session recorded
title "Daisy Jewelry Fun Quirky Realistic Scissors Lightbulb Hair
Clips..." on 2026-12-23; treat as prior evidence, re-verify at RFQ.

| # | Supplier | Platform | Listed price | MOQ | Location | Evidence |
|---|---|---|---|---|---|---|
| B1 | Reference listing seller (name null) | Alibaba | null | null | null | https://www.alibaba.com/x/19JnR6?ck=pdp, unreadable via fetch 2026-12-24 |
| B2 | Yiwu Shes Jewelry Co., Ltd. | Accio/Alibaba aggregation | US$2.49-2.59 | 12 pieces | Yiwu, Zhejiang, CN | "Funny PVC Claw Clip... Women's Knife Hair Clip", manufacturer tag, search 2026-12-24, https://www.accio.com/plp/claw-jaw-manufacturer |
| B3 | Yiwu Yuyue Accessories (义乌市妤悦饰品有限公司) | MoveOn cross-border | 26.76 (currency/unit basis unclear, treat as unverified) | null | Yiwu, CN | Knife hairpin BB clip, plastic, 0.01 kg, origin Yiwu, https://moveon.global/BD_en/products/0000000HSVX7EZTG-fun-and-creative-artificial-knife-hairpin-female-side-bangs-broken-hair-duckbill-clip-headwear-photo-props-popular-hairpin/1AC3234355533500 |
| B4 | Henan Jingyu Network Technology Co., Ltd. | Accio/Alibaba aggregation | US$0.19-0.24 | 100 pieces | Henan, CN | "Fun Light Bulb Hair Clip...", search 2026-12-24; bulb construction (clear 3D acrylic vs LED) unverified |
| B5 | Shenzhen Hengbo Gifts Co., Ltd. | Accio/Alibaba aggregation | US$0.14-0.23 | 500 pieces | Shenzhen, CN | "Funny Lighted Bulb Shape Hair Clips", search 2026-12-24; MOQ breaches pilot cap as listed; design unverified |
| B6 | Yiwu Ants Electronic Commerce Firm | Accio/Alibaba aggregation | US$0.43 | 10 pieces | Yiwu, CN | "Wholesale Gold Silver Scissors and Combs Hair Clips... Scissors Style Metal Hair Claws", search 2026-12-24 |

Facts: no single verified supplier for the exact 4-piece set was
found in open search. Knife, scissors, and bulb designs exist as
separate listings from Yiwu/Henan/Shenzhen sellers at low MOQs.
Cleaver design: no exact listing found; null.
Estimates: none. Listed prices above are aggregator-displayed, dated
2026-12-24 search, not written quotes.
Unknowns: exact bulb construction, mixed-design MOQ, set pricing,
packed weight, card packaging, sample cost, lead time. All null.

Recommendation: approve B1 (reference seller, identity to confirm in
Alibaba UI by Davin or browser agent), B2, B4, B6 for RFQ; B3 as
backup; B5 benchmark only. RFQ must ask each supplier for all four
designs as a set, since set assembly may be the real constraint.

## Risks and critique

- Aggregator data (Accio) may be stale or mismatched; prices are
  discovery signals, not quotable facts. Written quotes decide.
- Hair-clip set may require multi-supplier assembly, adding fixed
  fees that the INR 238/set ceiling cannot absorb. RFQ answers will
  show this; kill criterion stands.
- Ice-cup exact-match supply at MOQ at or under 100 is unproven;
  A1/A2/A3 are the test.

## Approval requested

Davin: approve, reject, or amend names A1-A5 and B1-B6. Approved
names receive the prepared RFQ; results enter the money engine
unchanged; qualification requires positive downside contribution
within 100 units / INR 100,000 aggregate cash.
