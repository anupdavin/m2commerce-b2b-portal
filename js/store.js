/**
 * M2Commerce SupplyOS — Local Prototype Store & Audit Logger
 * Persists state to localStorage with safe migration, JSON/CSV export, and HTML escaping.
 */

import {
  INITIAL_SETTINGS,
  INITIAL_SUPPLIERS,
  INITIAL_SKUS,
  INITIAL_QUOTES,
  INITIAL_RFQS,
  INITIAL_POS,
  INITIAL_AUDIT_LOG,
} from './seed.js';
import { calculateUnitEconomics, evaluatePilotPortfolio, formatMicro, fromMicro } from './money.js';

const STORAGE_KEY = 'm2commerce_supplyos_v1';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function cloneSeed() {
  return JSON.parse(
    JSON.stringify({
      version: 1,
      settings: INITIAL_SETTINGS,
      suppliers: INITIAL_SUPPLIERS,
      skus: INITIAL_SKUS,
      quotes: INITIAL_QUOTES,
      rfqs: INITIAL_RFQS,
      pos: INITIAL_POS,
      auditLog: INITIAL_AUDIT_LOG,
    })
  );
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneSeed();
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.settings || !Array.isArray(parsed.skus)) {
      return cloneSeed();
    }
    return parsed;
  } catch {
    return cloneSeed();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('localStorage save skipped:', err);
  }
}

export function clearState() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return cloneSeed();
}

export function logAudit(state, { actor, action, target, delta = '' }) {
  const nextNum = state.auditLog.length + 1;
  const id = `AUD-${String(nextNum).padStart(4, '0')}`;
  state.auditLog.unshift({
    id,
    ts: new Date().toISOString(),
    actor: actor || (state.settings.viewRole === 'supplier' ? `Supplier (${state.settings.previewSupplierId})` : 'Buyer Admin'),
    action,
    target,
    delta,
  });
  if (state.auditLog.length > 250) {
    state.auditLog.length = 250;
  }
}

export function generateId(prefix, existingList) {
  const max = existingList.reduce((acc, item) => {
    const m = String(item.id || '').match(/(\d+)$/);
    return m ? Math.max(acc, Number(m[1])) : acc;
  }, 0);
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

export function buildLandedCostCsv(state) {
  const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);
  const d = state.settings.precision;
  const headers = [
    'SKU ID',
    'SKU Title',
    'Supplier',
    'Channel',
    'Incoterm',
    'Quote ID',
    'Currency',
    'Unit Price (Foreign)',
    'MOQ',
    'Qty',
    'Actual Wt (kg)',
    'Vol Wt (kg)',
    'Chargeable Wt (kg)',
    'FOB Base (INR)',
    'FX Spread (INR)',
    'Wire+EXW+QC (INR/u)',
    'Freight (INR/u)',
    'Vol Penalty (INR/u)',
    'Insurance (INR/u)',
    'BCD (INR/u)',
    'SWS (INR/u)',
    'IGST Cash (INR/u)',
    'CHA (INR/u)',
    'Landed Cash (INR/u)',
    'Landed Eco post-ITC (INR/u)',
    'Selling Price (INR)',
    'Net Revenue ex-GST (INR)',
    'Packaging (INR)',
    'Delivery (INR)',
    'Marketplace Fee (INR)',
    'Gateway Fee (INR)',
    'CAC (INR)',
    'RTO Reserve (INR)',
    'Defect Reserve (INR)',
    'Contribution (INR/u)',
    'Margin % (vs Net Rev)',
    'Break-even SP (INR)',
    'Pilot Cash Total (INR)',
    'Reconciliation Delta (INR)',
  ];

  const rows = [headers.join(',')];
  for (const sku of state.skus) {
    const quote = state.quotes.find((q) => q.id === sku.defaultQuoteId) || state.quotes.find((q) => q.skuId === sku.id);
    if (!quote) continue;
    const sup = state.suppliers.find((s) => s.id === quote.supplierId);
    const qty = sku.proposedQty || quote.moq || 10;
    const e = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: qty });
    const f = (m, dec = d) => (m === null || m === undefined ? '' : formatMicro(m, { decimals: dec, grouped: false }));
    const cells = [
      sku.id,
      `"${sku.title.replace(/"/g, '""')}"`,
      `"${(sup?.name || '').replace(/"/g, '""')}"`,
      sup?.channel || '',
      quote.incoterm || '',
      quote.id,
      e.currency,
      f(e.unitPriceForeignMicro, 4),
      quote.moq ?? '',
      qty,
      f(e.actualWeightKg, 4),
      f(e.volWeightKg, 4),
      f(e.chargeableWeightKg, 4),
      f(e.baseFobInrBaseFx),
      f(e.fxSpreadInrUnit),
      f(e.wireFeeInrUnit + e.exwPickupInrUnit + e.inspectionFeeInrUnit),
      f(e.baseFreightUnit),
      f(e.volPenaltyInrUnit),
      f(e.insuranceUnit),
      f(e.bcdUnit),
      f(e.swsUnit),
      f(e.igstUnit),
      f(e.chaFeeInrUnit),
      f(e.landedCashUnit),
      f(e.landedEconomicUnit),
      f(e.sellingPriceUnit),
      f(e.netRevenueUnit),
      f(e.packagingUnit),
      f(e.deliveryUnit),
      f(e.marketplaceFeeUnit),
      f(e.paymentGatewayUnit),
      f(e.cacUnit),
      f(e.rtoReserveUnit),
      f(e.defectReserveUnit),
      f(e.contributionUnit),
      f(e.marginPct, 2),
      f(e.breakEvenSpUnit),
      f(e.pilotCashTotal),
      f(e.reconciliationDeltaMicro, 6),
    ];
    rows.push(cells.join(','));
  }

  // Summary line
  rows.push('');
  rows.push(`Portfolio Total Units,${portfolio.totalUnits},Cap,${portfolio.maxUnits}`);
  rows.push(`Portfolio Total Cash (INR),${formatMicro(portfolio.totalCashMicro, { decimals: d, grouped: false })},Cap,${fromMicro(portfolio.maxCashMicro)}`);
  return rows.join('\n');
}

export function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 100);
}
