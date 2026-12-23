/**
 * M2Commerce SupplyOS — Exact Micro-Unit Financial Engine
 * Uses BigInt scaled by 1,000,000 (1e6 micro-units per currency unit / 0.0001 cent precision).
 * Zero IEEE-754 floating-point drift. Zero double-counting.
 */

export const SCALE = 1_000_000n;
const HUNDRED = 100n;

/**
 * Parse a decimal string, number, or bigint into scaled BigInt micro-units.
 * Returns null if input is null, undefined, empty, or NaN.
 */
export function toMicro(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'bigint') return value;
  const raw = String(value).trim().replace(/,/g, '');
  if (!raw || !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(raw)) return null;
  const neg = raw.startsWith('-');
  const unsigned = raw.replace(/^[+-]/, '');
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const padded = (fracPart + '0000000').slice(0, 7);
  const six = padded.slice(0, 6);
  const seventh = Number(padded[6]);
  let micro = BigInt(intPart || '0') * SCALE + BigInt(six);
  if (seventh >= 5) micro += 1n;
  return neg ? -micro : micro;
}

/**
 * Exact rounded BigInt multiplication: (a * b) / SCALE
 */
export function mulMicro(a, b) {
  if (a === null || b === null) return null;
  const prod = a * b;
  const neg = prod < 0n;
  const abs = neg ? -prod : prod;
  const rounded = (abs + SCALE / 2n) / SCALE;
  return neg ? -rounded : rounded;
}

/**
 * Exact rounded BigInt division: (a * SCALE) / b
 */
export function divMicro(a, b) {
  if (a === null || b === null || b === 0n) return null;
  const neg = (a < 0n) !== (b < 0n);
  const absA = a < 0n ? -a : a;
  const absB = b < 0n ? -b : b;
  const rounded = (absA * SCALE + absB / 2n) / absB;
  return neg ? -rounded : rounded;
}

/**
 * Exact percentage of base: (base * pct) / 100
 * where pct is scaled micro-units (e.g., 18% => toMicro(18))
 */
export function pctOf(base, pctMicro) {
  if (base === null || pctMicro === null) return null;
  const num = base * pctMicro;
  const denom = 100n * SCALE;
  const neg = num < 0n;
  const abs = neg ? -num : num;
  const rounded = (abs + denom / 2n) / denom;
  return neg ? -rounded : rounded;
}

/**
 * Convert micro-unit BigInt to JS number (for chart ratios only — never for math chains).
 */
export function fromMicro(m) {
  if (m === null || m === undefined) return null;
  return Number(m) / 1_000_000;
}

/**
 * Format micro-unit BigInt with exact precision (2, 3, 4, or 5 decimal places) and optional Indian grouping.
 */
export function formatMicro(micro, { decimals = 3, prefix = '', suffix = '', grouped = true } = {}) {
  if (micro === null || micro === undefined) return '—';
  const d = Math.max(0, Math.min(6, decimals));
  const neg = micro < 0n;
  const abs = neg ? -micro : micro;
  const factor = 10n ** BigInt(6 - d);
  const roundedUnits = factor === 1n ? abs : (abs + factor / 2n) / factor;
  const divisor = 10n ** BigInt(d);
  const intVal = roundedUnits / divisor;
  const fracVal = roundedUnits % divisor;
  let intStr = intVal.toString();
  if (grouped) {
    if (prefix.includes('₹') && intStr.length > 3) {
      const last3 = intStr.slice(-3);
      const rest = intStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
      intStr = `${rest},${last3}`;
    } else {
      intStr = intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
  }
  const fracStr = d > 0 ? `.${fracVal.toString().padStart(d, '0')}` : '';
  return `${neg ? '−' : ''}${prefix}${intStr}${fracStr}${suffix}`;
}

export function formatInr(micro, decimals = 3) {
  return formatMicro(micro, { decimals, prefix: '₹', grouped: true });
}

export function formatFx(micro, currency = 'USD', decimals = 4) {
  const sym = currency === 'CNY' ? '¥' : currency === 'INR' ? '₹' : '$';
  return formatMicro(micro, { decimals, prefix: sym, grouped: true });
}

/**
 * Pick best supplier tier price for a given order quantity.
 * tiers: [{ minQty: number, unitPrice: string|number }]
 */
export function resolveTierPrice(quote, qty) {
  if (!quote) return { price: null, tier: null };
  const tiers = Array.isArray(quote.priceTiers) ? [...quote.priceTiers].sort((a, b) => a.minQty - b.minQty) : [];
  if (tiers.length === 0) {
    return { price: toMicro(quote.unitPrice), tier: null };
  }
  let matched = null;
  for (const t of tiers) {
    if (qty >= t.minQty) matched = t;
  }
  if (!matched) {
    return { price: toMicro(tiers[0].unitPrice), tier: tiers[0], belowMinTier: true };
  }
  return { price: toMicro(matched.unitPrice), tier: matched, belowMinTier: false };
}

/**
 * Full precision unit economics & leakage calculation.
 * Returns exact BigInt micro-units for every single line item and verifies zero reconciliation error.
 */
export function calculateUnitEconomics({
  sku,
  quote,
  settings,
  qtyOverride = null,
  shocks = null,
}) {
  const missingFields = [];
  const qtyNum = Number(qtyOverride ?? quote?.proposedQty ?? sku?.proposedQty ?? 0);
  const qty = qtyNum > 0 ? Math.floor(qtyNum) : 0;
  const qtyMicro = toMicro(qty);

  // Determine currency & FX base
  const currency = quote?.currency || 'USD';
  const baseFxInput =
    currency === 'INR'
      ? 1
      : currency === 'CNY'
        ? (quote?.fxRateOverride ?? settings.fx.cnyInr)
        : (quote?.fxRateOverride ?? settings.fx.usdInr);

  let fxBaseMicro = toMicro(baseFxInput);
  const fxSpreadPctMicro = currency === 'INR' ? 0n : (toMicro(quote?.fxSpreadPct ?? settings.fx.bankSpreadPct) ?? 0n);

  // Optional downside stress shocks
  if (shocks?.fxPct) {
    fxBaseMicro = mulMicro(fxBaseMicro, SCALE + divMicro(toMicro(shocks.fxPct), 100n * SCALE));
  }

  const effectiveFxMicro = currency === 'INR' ? SCALE : fxBaseMicro + pctOf(fxBaseMicro, fxSpreadPctMicro);
  const fxSpreadDeltaPerForeign = effectiveFxMicro - fxBaseMicro;

  // Resolve unit price in foreign currency
  const tierResult = resolveTierPrice(quote, qty || 1);
  const unitPriceForeignMicro = tierResult.price;
  if (unitPriceForeignMicro === null) missingFields.push('Supplier unit price');
  if (!quote?.moq && quote?.moq !== 0) missingFields.push('Supplier MOQ');

  // Unit customs/tooling/packaging add-ons (foreign)
  const unitAddonForeignMicro = toMicro(quote?.unitAddonForeign ?? 0) ?? 0n;
  const inspectionFeeInrTotal = toMicro(quote?.inspectionFeeInr ?? 0) ?? 0n;
  const wireFeeInrTotal = currency === 'INR' ? 0n : (toMicro(quote?.wireFeeInr ?? settings.fx.wireFeeInr) ?? 0n);
  const exwPickupInrTotal = quote?.incoterm === 'EXW' ? (toMicro(quote?.exwPickupInr ?? settings.logistics.defaultExwPickupInr) ?? 0n) : 0n;
  const chaFeeInrTotal = toMicro(quote?.chaFeeInr ?? settings.logistics.defaultChaFeeInr) ?? 0n;

  // Per-unit splits
  const baseFobInrBaseFx = unitPriceForeignMicro !== null ? mulMicro(unitPriceForeignMicro + unitAddonForeignMicro, fxBaseMicro) : null;
  const fxSpreadInrUnit = unitPriceForeignMicro !== null ? mulMicro(unitPriceForeignMicro + unitAddonForeignMicro, fxSpreadDeltaPerForeign) : 0n;
  const fobInrUnit = baseFobInrBaseFx !== null ? baseFobInrBaseFx + fxSpreadInrUnit : null;

  const wireFeeInrUnit = qty > 0 ? divMicro(wireFeeInrTotal, qtyMicro) : 0n;
  const exwPickupInrUnit = qty > 0 ? divMicro(exwPickupInrTotal, qtyMicro) : 0n;
  const inspectionFeeInrUnit = qty > 0 ? divMicro(inspectionFeeInrTotal, qtyMicro) : 0n;
  const chaFeeInrUnit = qty > 0 ? divMicro(chaFeeInrTotal, qtyMicro) : 0n;

  // Weights: actual gross vs volumetric (L*W*H cm / divisor)
  const grossGrams = toMicro(quote?.packedWeightGrams ?? sku?.packedWeightGrams);
  const lenCm = toMicro(quote?.lengthCm ?? sku?.lengthCm);
  const widCm = toMicro(quote?.widthCm ?? sku?.widthCm);
  const hgtCm = toMicro(quote?.heightCm ?? sku?.heightCm);
  const volDivisor = toMicro(settings.logistics.volumetricDivisor ?? 5000);

  let actualWeightKg = grossGrams !== null ? divMicro(grossGrams, 1000n * SCALE) : null;
  let volWeightKg = null;
  if (lenCm !== null && widCm !== null && hgtCm !== null && volDivisor) {
    const volCm3 = mulMicro(mulMicro(lenCm, widCm), hgtCm);
    volWeightKg = divMicro(volCm3, volDivisor);
  }
  if (actualWeightKg === null) missingFields.push('Packed gross weight');
  if (volWeightKg === null) missingFields.push('Carton dimensions (L×W×H)');

  const chargeableWeightKg =
    actualWeightKg !== null && volWeightKg !== null
      ? (volWeightKg > actualWeightKg ? volWeightKg : actualWeightKg)
      : (actualWeightKg ?? volWeightKg ?? null);
  const isVolumetricPenalty = actualWeightKg !== null && volWeightKg !== null && volWeightKg > actualWeightKg;
  const volPenaltyKg = isVolumetricPenalty ? volWeightKg - actualWeightKg : 0n;

  // Freight per unit (DDP skips separate freight/duty if all-in)
  const isDdp = quote?.incoterm === 'DDP';
  let freightRateKg = toMicro(quote?.freightRatePerKgInr ?? settings.logistics.airCourierRatePerKgInr) ?? 0n;
  if (shocks?.freightPct) {
    freightRateKg = mulMicro(freightRateKg, SCALE + divMicro(toMicro(shocks.freightPct), 100n * SCALE));
  }

  const baseFreightUnit =
    isDdp
      ? 0n
      : quote?.freightUnitInrOverride !== null && quote?.freightUnitInrOverride !== undefined && quote?.freightUnitInrOverride !== ''
        ? (() => {
            let f = toMicro(quote.freightUnitInrOverride) ?? 0n;
            if (shocks?.freightPct) {
              f = mulMicro(f, SCALE + divMicro(toMicro(shocks.freightPct), 100n * SCALE));
            }
            return f;
          })()
        : (chargeableWeightKg !== null ? mulMicro(chargeableWeightKg, freightRateKg) : null);

  const volPenaltyInrUnit =
    isDdp || !isVolumetricPenalty || (quote?.freightUnitInrOverride !== null && quote?.freightUnitInrOverride !== undefined && quote?.freightUnitInrOverride !== '')
      ? 0n
      : mulMicro(volPenaltyKg, freightRateKg);

  // Insurance (notional 1.125% of FOB+Freight per Indian Customs valuation if unspecified)
  const insPct = isDdp ? 0n : (toMicro(quote?.insurancePct ?? settings.customs.defaultInsurancePct) ?? 0n);
  const insuranceUnit =
    fobInrUnit !== null && baseFreightUnit !== null ? pctOf(fobInrUnit + exwPickupInrUnit + baseFreightUnit, insPct) : 0n;

  // CIF Assessable Value
  const cifUnit =
    fobInrUnit !== null && baseFreightUnit !== null
      ? fobInrUnit + exwPickupInrUnit + baseFreightUnit + insuranceUnit
      : null;

  // Customs Duties (India): BCD + SWS (10% of BCD) + IGST on (CIF + BCD + SWS)
  const bcdPct = isDdp ? 0n : (toMicro(quote?.bcdPct ?? sku?.bcdPct ?? settings.customs.defaultBcdPct) ?? 0n);
  const swsPctOfBcd = isDdp ? 0n : (toMicro(settings.customs.swsPctOfBcd ?? 10) ?? 0n);
  const igstPct = isDdp ? 0n : (toMicro(quote?.igstPct ?? sku?.igstPct ?? settings.customs.defaultIgstPct) ?? 0n);

  const bcdUnit = cifUnit !== null ? pctOf(cifUnit, bcdPct) : null;
  const swsUnit = bcdUnit !== null ? pctOf(bcdUnit, swsPctOfBcd) : null;
  const igstBase = cifUnit !== null && bcdUnit !== null && swsUnit !== null ? cifUnit + bcdUnit + swsUnit : null;
  const igstUnit = igstBase !== null ? pctOf(igstBase, igstPct) : null;

  // Landed Cost (Cash Outlay includes IGST even if recoverable!)
  const landedCashUnit =
    cifUnit !== null && bcdUnit !== null && swsUnit !== null && igstUnit !== null
      ? cifUnit + bcdUnit + swsUnit + igstUnit + wireFeeInrUnit + inspectionFeeInrUnit + (isDdp ? 0n : chaFeeInrUnit)
      : null;

  // Net Economic Landed Cost (excludes recoverable IGST when ITC eligible)
  const itcEligible = Boolean(settings.customs.itcEligible && !isDdp);
  const recoverableIgstUnit = itcEligible && igstUnit !== null ? igstUnit : 0n;
  const landedEconomicUnit = landedCashUnit !== null ? landedCashUnit - recoverableIgstUnit : null;

  // Selling & Domestic Fulfillment
  let sellingPriceUnit = toMicro(sku?.sellingPriceInr);
  if (sellingPriceUnit === null) missingFields.push('Target selling price');
  if (sellingPriceUnit !== null && shocks?.sellingPricePct) {
    // e.g. -10%
    sellingPriceUnit = mulMicro(sellingPriceUnit, SCALE + divMicro(toMicro(shocks.sellingPricePct), 100n * SCALE));
  }

  const outputGstPct = toMicro(sku?.outputGstPct ?? settings.domestic.defaultOutputGstPct) ?? 0n;
  const gstDivisor = SCALE + divMicro(outputGstPct, 100n * SCALE);
  const netRevenueUnit = sellingPriceUnit !== null ? divMicro(sellingPriceUnit, gstDivisor) : null;
  const outputGstUnit = sellingPriceUnit !== null && netRevenueUnit !== null ? sellingPriceUnit - netRevenueUnit : null;

  const packagingUnit = toMicro(sku?.packagingInr);
  const deliveryUnit = toMicro(sku?.deliveryInr);
  const mktPct = toMicro(sku?.marketplaceFeePct ?? settings.domestic.defaultMarketplaceFeePct) ?? 0n;
  const mktFixedUnit = toMicro(sku?.marketplaceFixedInr ?? settings.domestic.defaultMarketplaceFixedInr) ?? 0n;
  const codGatewayPct = toMicro(sku?.paymentGatewayPct ?? settings.domestic.defaultGatewayPct) ?? 0n;
  let cacUnit = toMicro(sku?.cacInr);
  let rtoRatePct = toMicro(sku?.rtoRatePct ?? settings.domestic.defaultRtoRatePct) ?? 0n;
  const defectRatePct = toMicro(sku?.defectRatePct ?? settings.domestic.defaultDefectRatePct) ?? 0n;
  const reverseShipUnit = toMicro(sku?.reverseShipInr ?? settings.domestic.defaultReverseShipInr) ?? 0n;

  if (packagingUnit === null) missingFields.push('India packaging cost');
  if (deliveryUnit === null) missingFields.push('India delivery cost');
  if (cacUnit === null) missingFields.push('CAC / Ad spend');

  if (cacUnit !== null && shocks?.cacPct) {
    cacUnit = mulMicro(cacUnit, SCALE + divMicro(toMicro(shocks.cacPct), 100n * SCALE));
  }
  if (shocks?.rtoPp) {
    rtoRatePct = rtoRatePct + toMicro(shocks.rtoPp);
    if (rtoRatePct < 0n) rtoRatePct = 0n;
  }

  const marketplaceFeeUnit =
    sellingPriceUnit !== null ? pctOf(sellingPriceUnit, mktPct) + mktFixedUnit : null;
  const paymentGatewayUnit = sellingPriceUnit !== null ? pctOf(sellingPriceUnit, codGatewayPct) : null;

  // Return / RTO reserve: rtoRate% * (forward delivery + reverse shipping + packaging damage)
  const rtoBase = (deliveryUnit ?? 0n) + reverseShipUnit + (packagingUnit ?? 0n);
  const rtoReserveUnit = deliveryUnit !== null ? pctOf(rtoBase, rtoRatePct) : null;

  // Defect / QA shrinkage reserve: defectRate% * landedEconomicUnit
  const defectReserveUnit = landedEconomicUnit !== null ? pctOf(landedEconomicUnit, defectRatePct) : 0n;

  // Contribution & Margin (computed on Net Economic Basis = Net Revenue ex-GST minus all economic costs)
  const domesticComplete =
    netRevenueUnit !== null &&
    landedEconomicUnit !== null &&
    packagingUnit !== null &&
    deliveryUnit !== null &&
    marketplaceFeeUnit !== null &&
    paymentGatewayUnit !== null &&
    cacUnit !== null &&
    rtoReserveUnit !== null;

  const totalDomesticCostUnit =
    packagingUnit !== null &&
    deliveryUnit !== null &&
    marketplaceFeeUnit !== null &&
    paymentGatewayUnit !== null &&
    cacUnit !== null &&
    rtoReserveUnit !== null
      ? packagingUnit + deliveryUnit + marketplaceFeeUnit + paymentGatewayUnit + cacUnit + rtoReserveUnit + defectReserveUnit
      : null;

  const contributionUnit = domesticComplete ? netRevenueUnit - landedEconomicUnit - totalDomesticCostUnit : null;
  const cashProfitUnit =
    domesticComplete && landedCashUnit !== null ? netRevenueUnit - landedCashUnit - totalDomesticCostUnit : null;

  const marginPct =
    contributionUnit !== null && netRevenueUnit !== null && netRevenueUnit > 0n
      ? mulMicro(divMicro(contributionUnit, netRevenueUnit), 100n * SCALE)
      : null;

  const grossMarginPct =
    contributionUnit !== null && sellingPriceUnit !== null && sellingPriceUnit > 0n
      ? mulMicro(divMicro(contributionUnit, sellingPriceUnit), 100n * SCALE)
      : null;

  // Reconciliation invariant check: verify netRevenue === sum(all economic components) + contribution
  let reconciliationDeltaMicro = null;
  if (domesticComplete) {
    const sumCost =
      baseFobInrBaseFx +
      fxSpreadInrUnit +
      wireFeeInrUnit +
      exwPickupInrUnit +
      inspectionFeeInrUnit +
      (isDdp ? 0n : chaFeeInrUnit) +
      baseFreightUnit +
      insuranceUnit +
      bcdUnit +
      swsUnit +
      (itcEligible ? 0n : igstUnit) +
      packagingUnit +
      deliveryUnit +
      marketplaceFeeUnit +
      paymentGatewayUnit +
      cacUnit +
      rtoReserveUnit +
      defectReserveUnit;
    reconciliationDeltaMicro = netRevenueUnit - (sumCost + contributionUnit);
  }

  // Pilot total cash outlay (inventory + freight + duties + recoverable IGST + launch opex buffer)
  // Using ALL-IN upfront landedCashUnit * qty (strict conservative pilot cash rule)
  const pilotCashLandedTotal = landedCashUnit !== null && qty > 0 ? mulMicro(landedCashUnit, qtyMicro) : null;
  const pilotVariableSellTotal =
    packagingUnit !== null && deliveryUnit !== null && cacUnit !== null && rtoReserveUnit !== null && qty > 0
      ? mulMicro(packagingUnit + deliveryUnit + cacUnit + rtoReserveUnit, qtyMicro)
      : null;
  const pilotCashTotal =
    pilotCashLandedTotal !== null ? pilotCashLandedTotal + (pilotVariableSellTotal ?? 0n) : null;

  // Analytical Break-even Selling Price (ex-fixed fees)
  // netRev = SP / (1+gst) - mktPct*SP - gwPct*SP = landedEco + pack + del + mktFixed + cac + rto + defect
  let breakEvenSpUnit = null;
  if (landedEconomicUnit !== null && packagingUnit !== null && deliveryUnit !== null && cacUnit !== null && rtoReserveUnit !== null) {
    const fixedPerUnit = landedEconomicUnit + packagingUnit + deliveryUnit + mktFixedUnit + cacUnit + rtoReserveUnit + defectReserveUnit;
    const netFactor = divMicro(SCALE, gstDivisor) - divMicro(mktPct, 100n * SCALE) - divMicro(codGatewayPct, 100n * SCALE);
    if (netFactor > 0n) {
      breakEvenSpUnit = divMicro(fixedPerUnit, netFactor);
    }
  }

  // Total Leakage (hidden non-obvious cost drains per unit)
  const totalHiddenLeakageUnit =
    fxSpreadInrUnit +
    wireFeeInrUnit +
    exwPickupInrUnit +
    inspectionFeeInrUnit +
    volPenaltyInrUnit +
    insuranceUnit +
    (swsUnit ?? 0n) +
    (rtoReserveUnit ?? 0n) +
    defectReserveUnit;

  // Total contribution on pilot qty
  const totalPilotProfit = contributionUnit !== null && qty > 0 ? mulMicro(contributionUnit, qtyMicro) : null;

  return {
    qty,
    currency,
    tier: tierResult.tier,
    belowMinTier: Boolean(tierResult.belowMinTier),
    missingFields,
    fxBaseMicro,
    effectiveFxMicro,
    fxSpreadPctMicro,
    unitPriceForeignMicro,
    baseFobInrBaseFx,
    fxSpreadInrUnit,
    fobInrUnit,
    wireFeeInrUnit,
    exwPickupInrUnit,
    inspectionFeeInrUnit,
    chaFeeInrUnit: isDdp ? 0n : chaFeeInrUnit,
    actualWeightKg,
    volWeightKg,
    chargeableWeightKg,
    isVolumetricPenalty,
    volPenaltyKg,
    volPenaltyInrUnit,
    freightRateKg,
    baseFreightUnit,
    insuranceUnit,
    cifUnit,
    bcdPct,
    bcdUnit,
    swsUnit,
    igstPct,
    igstUnit,
    itcEligible,
    recoverableIgstUnit,
    landedCashUnit,
    landedEconomicUnit,
    sellingPriceUnit,
    outputGstPct,
    outputGstUnit,
    netRevenueUnit,
    packagingUnit,
    deliveryUnit,
    marketplaceFeeUnit,
    paymentGatewayUnit,
    cacUnit,
    rtoRatePct,
    rtoReserveUnit,
    defectRatePct,
    defectReserveUnit,
    totalDomesticCostUnit,
    contributionUnit,
    cashProfitUnit,
    marginPct,
    grossMarginPct,
    reconciliationDeltaMicro,
    pilotCashLandedTotal,
    pilotVariableSellTotal,
    pilotCashTotal,
    totalPilotProfit,
    breakEvenSpUnit,
    totalHiddenLeakageUnit,
    isComplete: domesticComplete,
  };
}

/**
 * Evaluate M2Commerce's 10 mandatory qualification gates for a SKU + Quote.
 */
export function evaluateGates({ sku, supplier, quote, baseEcon, downsideEcon, settings, portfolio }) {
  const th = settings.gates;
  const gates = [];

  // 1. China Origin Verified
  const isCN = supplier?.country === 'CN';
  const isVerifiedFactory = supplier?.entityType === 'Verified Factory' && supplier?.verificationStatus === 'Verified';
  gates.push({
    id: 'origin',
    label: 'CN Origin & Factory Audit',
    status: !isCN ? 'fail' : isVerifiedFactory ? 'pass' : 'warn',
    detail: !isCN
      ? 'Domestic / non-CN supplier paused'
      : isVerifiedFactory
        ? `Audited ${supplier.city || 'CN'} factory`
        : `${supplier?.entityType || 'Listing'} — unverified factory`,
  });

  // 2. MOQ <= Proposed Units
  const moq = quote?.moq;
  const qty = baseEcon.qty;
  gates.push({
    id: 'moq',
    label: 'MOQ ≤ Pilot Qty',
    status: moq === null || moq === undefined ? 'warn' : qty >= moq ? (moq <= th.maxPilotUnits ? 'pass' : 'fail') : 'fail',
    detail:
      moq === null || moq === undefined
        ? 'MOQ missing — blocks PO'
        : qty < moq
          ? `MOQ ${moq} exceeds qty ${qty}`
          : moq > th.maxPilotUnits
            ? `MOQ ${moq} > ${th.maxPilotUnits} cap`
            : `MOQ ${moq} ≤ ${qty} units`,
  });

  // 3. Price Band ₹399–₹1,499
  const sp = baseEcon.sellingPriceUnit;
  const minP = toMicro(th.priceMinInr);
  const maxP = toMicro(th.priceMaxInr);
  gates.push({
    id: 'priceBand',
    label: `Price Band ${formatInr(minP, 0)}–${formatInr(maxP, 0)}`,
    status: sp === null ? 'warn' : sp >= minP && sp <= maxP ? 'pass' : 'fail',
    detail: sp === null ? 'Target price missing' : formatInr(sp, 2),
  });

  // 4. Contribution >= ₹100.000
  const minContrib = toMicro(th.minContributionInr);
  gates.push({
    id: 'contribution',
    label: `Contribution ≥ ${formatInr(minContrib, 0)}/unit`,
    status: baseEcon.contributionUnit === null ? 'warn' : baseEcon.contributionUnit >= minContrib ? 'pass' : 'fail',
    detail:
      baseEcon.contributionUnit === null
        ? `${baseEcon.missingFields.length} cost inputs missing`
        : formatInr(baseEcon.contributionUnit, 3),
  });

  // 5. Net Margin >= 25.00%
  const minMargin = toMicro(th.minMarginPct);
  gates.push({
    id: 'margin',
    label: `Net Margin ≥ ${th.minMarginPct}%`,
    status: baseEcon.marginPct === null ? 'warn' : baseEcon.marginPct >= minMargin ? 'pass' : 'fail',
    detail: baseEcon.marginPct === null ? 'Unverified' : `${formatMicro(baseEcon.marginPct, { decimals: 2, grouped: false })}%`,
  });

  // 6. Downside >= ₹0.000
  gates.push({
    id: 'downside',
    label: 'Downside Stress ≥ ₹0.000',
    status: downsideEcon?.contributionUnit === null ? 'warn' : downsideEcon.contributionUnit >= 0n ? 'pass' : 'fail',
    detail:
      downsideEcon?.contributionUnit === null ? 'Missing inputs' : formatInr(downsideEcon.contributionUnit, 3),
  });

  // 7. Portfolio Aggregate Units <= 100
  gates.push({
    id: 'pilotUnits',
    label: `Aggregate Qty ≤ ${th.maxPilotUnits}`,
    status: portfolio.totalUnits <= th.maxPilotUnits ? 'pass' : 'fail',
    detail: `${portfolio.totalUnits} / ${th.maxPilotUnits} units`,
  });

  // 8. Portfolio Aggregate Cash <= ₹100,000
  const capMicro = toMicro(th.maxPilotCashInr);
  gates.push({
    id: 'pilotCash',
    label: `Aggregate Cash ≤ ${formatInr(capMicro, 0)}`,
    status: portfolio.totalCashMicro <= capMicro ? 'pass' : 'fail',
    detail: `${formatInr(portfolio.totalCashMicro, 2)} / ${formatInr(capMicro, 0)}`,
  });

  // 9. Compliance Cleared
  const compOk = sku?.complianceStatus === 'Cleared';
  gates.push({
    id: 'compliance',
    label: 'BIS / QCO / Food / Labeling',
    status: compOk ? 'pass' : sku?.complianceStatus === 'Blocked' ? 'fail' : 'warn',
    detail: sku?.complianceStatus || 'Unverified',
  });

  const fails = gates.filter((g) => g.status === 'fail').length;
  const warns = gates.filter((g) => g.status === 'warn').length;
  const passes = gates.filter((g) => g.status === 'pass').length;
  const overall = fails > 0 ? 'blocked' : warns > 0 ? 'pending' : 'qualified';

  return { gates, fails, warns, passes, overall };
}

/**
 * Evaluate aggregate pilot portfolio against hard caps (<= 100 units, <= ₹100,000 cash).
 */
export function evaluatePilotPortfolio(pos, skus, quotes, settings) {
  let totalUnits = 0;
  let totalCashMicro = 0n;
  let totalExpectedProfitMicro = 0n;
  let totalRecoverableIgstMicro = 0n;
  let totalHiddenLeakageMicro = 0n;
  let weightedNetRevMicro = 0n;
  let weightedContribMicro = 0n;
  let hasCompleteEconomics = false;

  const lines = [];
  for (const po of pos) {
    if (po.status === 'Cancelled' || po.status === 'Rejected') continue;
    const sku = skus.find((s) => s.id === po.skuId);
    const quote = quotes.find((q) => q.id === po.quoteId);
    if (!sku || !quote) continue;
    const econ = calculateUnitEconomics({ sku, quote, settings, qtyOverride: po.qty });
    totalUnits += po.qty;
    if (econ.pilotCashTotal !== null) totalCashMicro += econ.pilotCashTotal;
    if (econ.recoverableIgstUnit !== null) totalRecoverableIgstMicro += mulMicro(econ.recoverableIgstUnit, toMicro(po.qty));
    totalHiddenLeakageMicro += mulMicro(econ.totalHiddenLeakageUnit, toMicro(po.qty));
    if (econ.isComplete && econ.contributionUnit !== null) {
      hasCompleteEconomics = true;
      totalExpectedProfitMicro += mulMicro(econ.contributionUnit, toMicro(po.qty));
      weightedNetRevMicro += mulMicro(econ.netRevenueUnit, toMicro(po.qty));
      weightedContribMicro += mulMicro(econ.contributionUnit, toMicro(po.qty));
    }
    lines.push({ po, sku, quote, econ });
  }

  const maxUnits = settings.gates.maxPilotUnits;
  const maxCashMicro = toMicro(settings.gates.maxPilotCashInr);
  const unitOverflow = Math.max(0, totalUnits - maxUnits);
  const cashOverflowMicro = totalCashMicro > maxCashMicro ? totalCashMicro - maxCashMicro : 0n;
  const weightedMarginPct =
    weightedNetRevMicro > 0n ? mulMicro(divMicro(weightedContribMicro, weightedNetRevMicro), 100n * SCALE) : null;

  return {
    totalUnits,
    maxUnits,
    unitOverflow,
    unitUtilizationPct: maxUnits > 0 ? Math.min(200, (totalUnits / maxUnits) * 100) : 0,
    totalCashMicro,
    maxCashMicro,
    cashOverflowMicro,
    cashUtilizationPct: maxCashMicro > 0n ? Math.min(200, fromMicro(mulMicro(divMicro(totalCashMicro, maxCashMicro), 100n * SCALE))) : 0,
    totalExpectedProfitMicro,
    totalRecoverableIgstMicro,
    totalHiddenLeakageMicro,
    weightedMarginPct,
    hasCompleteEconomics,
    capBreached: unitOverflow > 0 || cashOverflowMicro > 0n,
    lines,
  };
}
