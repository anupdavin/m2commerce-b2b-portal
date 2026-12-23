import assert from 'node:assert/strict';
import {
  calculateUnitEconomics,
  evaluatePilotPortfolio,
  formatInr,
  formatMicro,
  toMicro,
} from '../js/money.js';
import {
  INITIAL_POS,
  INITIAL_QUOTES,
  INITIAL_SETTINGS,
  INITIAL_SKUS,
} from '../js/seed.js';

// 1. Exact micro-unit decimal arithmetic (zero float drift)
assert.equal(toMicro('0.1') + toMicro('0.2'), toMicro('0.3'));
assert.equal(toMicro('0.001') + toMicro('0.002'), toMicro('0.003'));
assert.equal(formatMicro(toMicro('1.23456'), { decimals: 5, grouped: false }), '1.23456');
assert.equal(formatInr(toMicro('123456.789'), 3), '₹1,23,456.789');

// 2. Check reconciliation delta === 0n across every complete SKU/quote
for (const q of INITIAL_QUOTES) {
  const sku = INITIAL_SKUS.find((s) => s.id === q.skuId);
  const econ = calculateUnitEconomics({ sku, quote: q, settings: INITIAL_SETTINGS, qtyOverride: 40 });
  if (econ.isComplete) {
    assert.equal(
      econ.reconciliationDeltaMicro,
      0n,
      `Reconciliation error on ${sku.id}/${q.id}: ${econ.reconciliationDeltaMicro}`
    );
  }
}

// 3. Verify QT-002 volumetric trap on IR-0012
const iceSku = INITIAL_SKUS.find((s) => s.id === 'IR-0012');
const q1 = INITIAL_QUOTES.find((q) => q.id === 'QT-001'); // Made-in-China FOB
const q2 = INITIAL_QUOTES.find((q) => q.id === 'QT-002'); // 1688 EXW bulky box
const q3 = INITIAL_QUOTES.find((q) => q.id === 'QT-003'); // Sea LCL flat-pack
const e1 = calculateUnitEconomics({ sku: iceSku, quote: q1, settings: INITIAL_SETTINGS, qtyOverride: 40 });
const e2 = calculateUnitEconomics({ sku: iceSku, quote: q2, settings: INITIAL_SETTINGS, qtyOverride: 40 });
const e3 = calculateUnitEconomics({ sku: iceSku, quote: q3, settings: INITIAL_SETTINGS, qtyOverride: 40 });

assert.equal(e2.isVolumetricPenalty, true, 'QT-002 must trigger volumetric penalty');
assert.equal(formatMicro(e2.volWeightKg, { decimals: 3 }), '0.972');
assert.ok(e2.baseFobInrBaseFx < e1.baseFobInrBaseFx, 'QT-002 FOB sticker must look cheaper than QT-001');
assert.ok(e2.landedEconomicUnit > e1.landedEconomicUnit, 'QT-002 true landed cost must exceed QT-001!');
assert.ok(e3.landedEconomicUnit < e1.landedEconomicUnit, 'QT-003 Sea LCL flat-pack must beat air cargo');

// 4. Verify Break-even SP solver accuracy within ±₹0.005
const beSku = { ...iceSku, sellingPriceInr: formatMicro(e3.breakEvenSpUnit, { decimals: 4, grouped: false }) };
const beCheck = calculateUnitEconomics({ sku: beSku, quote: q3, settings: INITIAL_SETTINGS, qtyOverride: 40 });
const absErr = beCheck.contributionUnit < 0n ? -beCheck.contributionUnit : beCheck.contributionUnit;
assert.ok(absErr <= 5000n, `Break-even solver error too high: ${formatInr(beCheck.contributionUnit, 6)}`);

// 5. Verify Recoverable IGST separation (Cash > Economic by exact IGST)
assert.equal(e3.landedCashUnit - e3.landedEconomicUnit, e3.igstUnit);

// 6. Verify Missing-data SKU (IR-0011) never fakes zero profitability
const missingSku = INITIAL_SKUS.find((s) => s.id === 'IR-0011');
const q8 = INITIAL_QUOTES.find((q) => q.id === 'QT-008');
const e8 = calculateUnitEconomics({ sku: missingSku, quote: q8, settings: INITIAL_SETTINGS, qtyOverride: 10 });
assert.equal(e8.isComplete, false);
assert.equal(e8.contributionUnit, null);
assert.ok(e8.missingFields.length >= 4);

// 7. Portfolio check + summary printout
const portfolio = evaluatePilotPortfolio(INITIAL_POS, INITIAL_SKUS, INITIAL_QUOTES, INITIAL_SETTINGS);
console.log('=== BASELINE PORTFOLIO SUMMARY ===');
console.log(`Units: ${portfolio.totalUnits} / ${portfolio.maxUnits}`);
console.log(`Total Cash (incl. IGST): ${formatInr(portfolio.totalCashMicro, 3)} / ₹1,00,000.000`);
console.log(`Recoverable IGST Locked: ${formatInr(portfolio.totalRecoverableIgstMicro, 3)}`);
console.log(`Expected Pilot Profit:   ${formatInr(portfolio.totalExpectedProfitMicro, 3)}`);
console.log(`Weighted Net Margin:     ${formatMicro(portfolio.weightedMarginPct, { decimals: 2 })}%`);
console.log(`Cap Breached:            ${portfolio.capBreached}`);
console.log('--- IR-0012 QUOTE COMPARISON (40u) ---');
console.log(`QT-001 (FOB Air):    FOB=${formatInr(e1.baseFobInrBaseFx, 3)} | Vol=${formatInr(e1.volPenaltyInrUnit, 3)} | LandedEco=${formatInr(e1.landedEconomicUnit, 3)} | Contrib=${formatInr(e1.contributionUnit, 3)}`);
console.log(`QT-002 (EXW Bulky):  FOB=${formatInr(e2.baseFobInrBaseFx, 3)} | Vol=${formatInr(e2.volPenaltyInrUnit, 3)} | LandedEco=${formatInr(e2.landedEconomicUnit, 3)} | Contrib=${formatInr(e2.contributionUnit, 3)}`);
console.log(`QT-003 (Sea Flat):   FOB=${formatInr(e3.baseFobInrBaseFx, 3)} | Vol=${formatInr(e3.volPenaltyInrUnit, 3)} | LandedEco=${formatInr(e3.landedEconomicUnit, 3)} | Contrib=${formatInr(e3.contributionUnit, 3)}`);
console.log(`Break-even SP (QT-003): ${formatInr(e3.breakEvenSpUnit, 3)} -> check contrib=${formatInr(beCheck.contributionUnit, 5)}`);

// 8. Cap guard breach detection
const bloatedPos = [...INITIAL_POS, { ...INITIAL_POS[0], id: 'PO-TEST', qty: 50 }];
const bloated = evaluatePilotPortfolio(bloatedPos, INITIAL_SKUS, INITIAL_QUOTES, INITIAL_SETTINGS);
assert.equal(bloated.capBreached, true);
assert.ok(bloated.unitOverflow > 0);

console.log('ALL PRECISION & INVARIANT TESTS PASSED (Δ = ₹0.000000)!');
