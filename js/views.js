/**
 * M2Commerce SupplyOS - Pure View Renderers
 * Buyer Admin views + Isolated Supplier View (zero margin/selling-price leakage to suppliers).
 */

import {
  calculateUnitEconomics,
  evaluateGates,
  evaluatePilotPortfolio,
  formatFx,
  formatInr,
  formatMicro,
  fromMicro,
  mulMicro,
  toMicro,
} from './money.js';
import { CHANNELS, PO_STAGES } from './seed.js';
import { esc } from './store.js';
import { ROLE_LABELS, ROLE_MATRIX, ROLES, canAwardQuote, canEditSettings, canPromotePo } from './auth.js';

export const NAV_BUYER = [
  { id: 'overview', label: 'Control Tower', icon: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>' },
  { id: 'operations', label: 'Supply Operations', icon: '<path d="M4 5h16M4 12h16M4 19h16"/><circle cx="8" cy="5" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="19" r="2"/>' },
  { id: 'suppliers', label: 'Suppliers', icon: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/>' },
  { id: 'catalog', label: 'SKUs & Cost Studio', icon: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>' },
  { id: 'rfqs', label: 'RFQ & Quote Compare', icon: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>' },
  { id: 'pos', label: 'Purchase Orders', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>' },
  { id: 'settings', label: 'Audit & Assumptions', icon: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>' },
  { id: 'access', label: 'Access & Roles', adminOnly: true, icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>' },
];

export const NAV_SUPPLIER = [
  { id: 'sup-home', label: 'Supplier Workspace', icon: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>' },
  { id: 'sup-rfqs', label: 'Assigned RFQs', icon: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/>' },
  { id: 'sup-pos', label: 'My Purchase Orders', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>' },
  { id: 'sup-docs', label: 'Compliance Docs', icon: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' },
];

export function statusBadge(status) {
  const s = String(status || 'Unverified');
  const low = s.toLowerCase();
  let cls = 'badge';
  if (/(pass|verified|cleared|qualified|awarded|received|qc pass)/.test(low)) cls += ' pass';
  else if (/(block|fail|reject|cancel|breach|screened out)/.test(low)) cls += ' fail';
  else if (/(pending|review|unverified|comparing|awaiting|draft|missing|estimate)/.test(low)) cls += ' warn';
  else if (/(locked|in transit|production|shortlist)/.test(low)) cls += ' accent';
  return `<span class="${cls}">${esc(s)}</span>`;
}

function buildWaterfallHtml(econ, d) {
  if (!econ.isComplete || !econ.netRevenueUnit || econ.netRevenueUnit <= 0n) {
    return `<div class="muted" style="font-size:12px;">Complete all missing cost inputs to visualize paisa-by-paisa cost waterfall.</div>`;
  }
  const segments = [
    { label: 'FOB Base', val: econ.baseFobInrBaseFx, color: '#0f3d5e' },
    { label: 'FX Spread+Wire+EXW', val: econ.fxSpreadInrUnit + econ.wireFeeInrUnit + econ.exwPickupInrUnit + econ.inspectionFeeInrUnit, color: '#2563eb' },
    { label: 'Freight+Ins+CHA', val: econ.baseFreightUnit + econ.insuranceUnit + econ.chaFeeInrUnit, color: '#0284c7' },
    { label: 'Duties (BCD+SWS)', val: (econ.bcdUnit ?? 0n) + (econ.swsUnit ?? 0n) + (econ.itcEligible ? 0n : (econ.igstUnit ?? 0n)), color: '#d97706' },
    { label: 'Pack+Ship+Mkt+GW', val: (econ.packagingUnit ?? 0n) + (econ.deliveryUnit ?? 0n) + (econ.marketplaceFeeUnit ?? 0n) + (econ.paymentGatewayUnit ?? 0n), color: '#64748b' },
    { label: 'CAC', val: econ.cacUnit ?? 0n, color: '#475569' },
    { label: 'RTO+Defect Reserve', val: (econ.rtoReserveUnit ?? 0n) + (econ.defectReserveUnit ?? 0n), color: '#b45309' },
    { label: econ.contributionUnit >= 0n ? 'Net Contribution' : 'Loss', val: econ.contributionUnit >= 0n ? econ.contributionUnit : 0n, color: '#0f766e' },
  ];
  const base = fromMicro(econ.netRevenueUnit);
  const bars = segments
    .filter((s) => s.val > 0n)
    .map((s) => {
      const pct = Math.max(0.4, (fromMicro(s.val) / base) * 100);
      return `<div class="wf-seg" style="width:${pct.toFixed(2)}%;background:${s.color}" title="${esc(s.label)}: ${formatInr(s.val, d)} (${pct.toFixed(2)}%)"></div>`;
    })
    .join('');
  const legend = segments
    .filter((s) => s.val > 0n)
    .map((s) => `<span><span class="wf-dot" style="background:${s.color}"></span>${esc(s.label)} <strong class="mono">${formatInr(s.val, d)}</strong></span>`)
    .join('');
  return `
    <div class="wf-bar-track">${bars}</div>
    <div class="wf-legend">${legend}</div>
  `;
}

export function renderOverview(state) {
  const d = state.settings.precision;
  const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);

  // Build Leakage & Risk Queue across all quotes/SKUs
  const alerts = [];
  if (portfolio.capBreached) {
    alerts.push({
      sev: 'fail',
      title: 'Pilot Cap Breached: Hard Stop',
      desc: `${portfolio.unitOverflow > 0 ? `+${portfolio.unitOverflow} units over 100 cap. ` : ''}${portfolio.cashOverflowMicro > 0n ? `+${formatInr(portfolio.cashOverflowMicro, d)} over ₹100,000 cap.` : ''}`,
      actionLabel: 'Fix POs',
      actionType: 'nav',
      actionId: 'pos',
    });
  }
  for (const q of state.quotes) {
    if (q.status === 'Rejected' || q.status === 'Blocked') continue;
    const sku = state.skus.find((s) => s.id === q.skuId);
    const sup = state.suppliers.find((s) => s.id === q.supplierId);
    if (!sku || !sup) continue;
    const e = calculateUnitEconomics({ sku, quote: q, settings: state.settings });
    if (e.isVolumetricPenalty && e.volPenaltyInrUnit > toMicro(15)) {
      alerts.push({
        sev: 'fail',
        title: `Volumetric Trap on ${q.id} (${sup.channel})`,
        desc: `Carton bills at ${formatMicro(e.volWeightKg, { decimals: 3 })}kg vs ${formatMicro(e.actualWeightKg, { decimals: 3 })}kg actual, leaking ${formatInr(e.volPenaltyInrUnit, d)}/unit extra freight.`,
        actionLabel: 'Compare RFQ',
        actionType: 'nav',
        actionId: 'rfqs',
      });
    }
    const down = calculateUnitEconomics({ sku, quote: q, settings: state.settings, shocks: state.settings.stressShocks });
    if (q.status === 'Awarded' && down.contributionUnit !== null && down.contributionUnit < 0n) {
      alerts.push({
        sev: 'warn',
        title: `Downside Loss Risk on ${sku.id}`,
        desc: `Under FX/Freight/SP/CAC shock, contribution drops to ${formatInr(down.contributionUnit, d)}/unit.`,
        actionLabel: 'Tune SKU',
        actionType: 'open-sku',
        actionId: sku.id,
      });
    }
  }
  const missingSku = state.skus.filter((s) => s.sellingPriceInr === null || s.packedWeightGrams === null);
  // Detect duplicated fixed fees across multiple active draft POs (wire + EXW + QC + CHA)
  if (portfolio.lines.length >= 2) {
    let totalFixedMicro = 0n;
    for (const { po, econ } of portfolio.lines) {
      const perU = econ.wireFeeInrUnit + econ.exwPickupInrUnit + econ.inspectionFeeInrUnit + econ.chaFeeInrUnit;
      totalFixedMicro += mulMicro(perU, toMicro(po.qty));
    }
    const avgFixedPerUnit = portfolio.totalUnits > 0 ? totalFixedMicro / BigInt(portfolio.totalUnits) : 0n;
    if (avgFixedPerUnit > toMicro(60)) {
      const singleShipmentEst = toMicro(state.settings.fx.wireFeeInr) + toMicro(state.settings.logistics.defaultChaFeeInr) + toMicro(1200);
      const saveEst = totalFixedMicro > singleShipmentEst ? totalFixedMicro - singleShipmentEst : 0n;
      alerts.push({
        sev: 'fail',
        title: `Fixed-Fee Drag: ${formatInr(avgFixedPerUnit, d)}/u across ${portfolio.lines.length} POs`,
        desc: `Splitting micro-orders burns ${formatInr(totalFixedMicro, 2)} in wire/QC/CHA. Consolidating via 1 China forwarder could save ~${formatInr(saveEst, 2)}!`,
        actionLabel: 'Inspect POs',
        actionType: 'nav',
        actionId: 'pos',
      });
    }
  }
  if (missingSku.length > 0) {
    alerts.push({
      sev: 'warn',
      title: `${missingSku.length} SKU missing verified cost/weight data`,
      desc: `${missingSku.map((s) => s.id).join(', ')} kept visibly null and blocked from qualification until supplier quotes confirmed.`,
      actionLabel: 'Open Catalog',
      actionType: 'nav',
      actionId: 'catalog',
    });
  }
  const unverifiedSups = state.suppliers.filter((s) => s.verificationStatus !== 'Verified' && s.verificationStatus !== 'Blocked');
  if (unverifiedSups.length > 0) {
    alerts.push({
      sev: 'warn',
      title: `${unverifiedSups.length} suppliers awaiting factory/doc verification`,
      desc: `Marketplace cards (Alibaba/1688) do not prove audited factory origin or India compliance.`,
      actionLabel: 'Verify Docs',
      actionType: 'nav',
      actionId: 'suppliers',
    });
  }

  const cashPct = Math.min(100, portfolio.cashUtilizationPct);
  const unitPct = Math.min(100, portfolio.unitUtilizationPct);

  const mixRows = portfolio.lines.map(({ po, sku, quote, econ }) => {
    const sup = state.suppliers.find((s) => s.id === quote.supplierId);
    const down = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: po.qty, shocks: state.settings.stressShocks });
    const g = evaluateGates({ sku, supplier: sup, quote, baseEcon: econ, downsideEcon: down, settings: state.settings, portfolio });
    return `
      <tr class="row-click" data-action="open-sku" data-id="${esc(sku.id)}">
        <td>
          <div class="nowrap" style="font-weight:600;"><span class="mono">${esc(po.id)}</span> · ${esc(sku.id)}</div>
          <div class="muted" style="font-size:11.5px;">${esc(sku.title)}</div>
        </td>
        <td>
          <div>${esc(sup?.name || '-')}</div>
          <div class="muted nowrap" style="font-size:11px;">${esc(sup?.channel || '')} · ${esc(quote.incoterm)}</div>
        </td>
        <td class="num">${po.qty}</td>
        <td class="num">${formatInr(econ.landedEconomicUnit, d)}</td>
        <td class="num" title="Includes recoverable IGST cash outlay">${formatInr(econ.pilotCashTotal, d)}</td>
        <td class="num ${econ.contributionUnit >= toMicro(state.settings.gates.minContributionInr) ? 'text-pass' : 'text-fail'}">${formatInr(econ.contributionUnit, d)}</td>
        <td class="num ${down.contributionUnit >= 0n ? 'text-pass' : 'text-fail'}">${formatInr(down.contributionUnit, d)}</td>
        <td class="nowrap">${statusBadge(g.overall === 'qualified' ? 'Qualified' : g.fails > 0 ? `${g.fails} Fail` : `${g.warns} Pending`)}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="stack-lg">
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="micro-label">Pilot Cash Committed</div>
          <div class="kpi-value ${portfolio.cashOverflowMicro > 0n ? 'text-fail' : ''}">${formatInr(portfolio.totalCashMicro, d)}</div>
          <div>
            <div class="meter" style="margin-top:8px;"><div class="meter-fill ${portfolio.cashOverflowMicro > 0n ? 'fail' : cashPct > 85 ? 'warn' : 'pass'}" style="width:${cashPct.toFixed(1)}%"></div></div>
            <div class="kpi-foot"><span>Cap: ₹100,000 (incl. IGST)</span><span class="mono">${portfolio.cashUtilizationPct.toFixed(2)}%</span></div>
          </div>
        </div>
        <div class="kpi-card">
          <div class="micro-label">Physical Units Allocated</div>
          <div class="kpi-value ${portfolio.unitOverflow > 0 ? 'text-fail' : ''}">${portfolio.totalUnits} <span style="font-size:13px;color:var(--text-muted);font-weight:400;">/ ${portfolio.maxUnits}</span></div>
          <div>
            <div class="meter" style="margin-top:8px;"><div class="meter-fill ${portfolio.unitOverflow > 0 ? 'fail' : unitPct > 85 ? 'warn' : 'pass'}" style="width:${unitPct.toFixed(1)}%"></div></div>
            <div class="kpi-foot"><span>${portfolio.lines.length} active draft POs</span><span class="mono">${portfolio.maxUnits - portfolio.totalUnits} remaining</span></div>
          </div>
        </div>
        <div class="kpi-card">
          <div class="micro-label">Est. Pilot Contribution</div>
          <div class="kpi-value ${portfolio.totalExpectedProfitMicro >= 0n ? 'text-pass' : 'text-fail'}">${formatInr(portfolio.totalExpectedProfitMicro, d)}</div>
          <div class="kpi-foot"><span>Weighted Net Margin</span><span class="mono">${portfolio.weightedMarginPct !== null ? formatMicro(portfolio.weightedMarginPct, { decimals: 2, grouped: false }) + '%' : '-'}</span></div>
        </div>
        <div class="kpi-card">
          <div class="micro-label">Hidden Cost Leakage</div>
          <div class="kpi-value text-warn">${formatInr(portfolio.totalHiddenLeakageMicro, d)}</div>
          <div class="kpi-foot"><span>Recoverable IGST Locked</span><span class="mono">${formatInr(portfolio.totalRecoverableIgstMicro, d)}</span></div>
        </div>
      </div>

      <div class="panel-flush">
        <div class="panel-header">
          <div>
            <h2 class="section-title">Active Pilot Portfolio Mix</h2>
            <p class="section-sub">Aggregate units & upfront cash outlay (incl. recoverable IGST) strictly checked against caps</p>
          </div>
          <button class="btn btn-secondary btn-sm" data-action="nav" data-id="pos">Manage POs</button>
        </div>
        <div class="table-wrap">
          <table class="data-table compact">
            <thead>
              <tr>
                <th>PO / SKU</th>
                <th>Supplier</th>
                <th class="num">Qty</th>
                <th class="num">Landed Eco/u</th>
                <th class="num">Total Cash</th>
                <th class="num">Contrib/u</th>
                <th class="num">Downside/u</th>
                <th>Gates</th>
              </tr>
            </thead>
            <tbody>${mixRows || '<tr><td colspan="8" class="muted" style="text-align:center;padding:24px;">No active POs in pilot mix.</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="section-head" style="margin-bottom:12px;">
          <div>
            <h2 class="section-title">Leakage & Risk Queue</h2>
            <p class="section-sub">Every single paisa protected before you wire a rupee</p>
          </div>
          <span class="badge ${alerts.some((a) => a.sev === 'fail') ? 'fail' : 'warn'}">${alerts.length} Active</span>
        </div>
        <div class="alert-grid">
          ${alerts.map((a) => `
            <div class="alert-item ${a.sev}">
              <div>
                <div class="alert-title">${esc(a.title)}</div>
                <div class="alert-desc">${esc(a.desc)}</div>
              </div>
              <button class="btn btn-secondary btn-xs" data-action="${esc(a.actionType)}" data-id="${esc(a.actionId)}">${esc(a.actionLabel)}</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="row-between">
          <div>
            <h2 class="section-title">Precision & Data Honesty Notice</h2>
            <p class="section-sub">Every currency computation runs on exact 64-bit integer micro-units (<span class="mono">10⁻⁶</span> precision, zero floating-point rounding drift). Reference product links & USD/INR <span class="mono">92.9088</span> come from your repository research records; freight, CAC, packaging & return rates marked <strong>Demo</strong> are editable test assumptions. Verify with live forwarder/supplier quotes before committing capital.</p>
          </div>
          <div class="row">
            <button class="btn btn-secondary btn-sm" data-action="nav" data-id="rfqs">Compare Quotes</button>
            <button class="btn btn-primary btn-sm" data-action="nav" data-id="catalog">Open Cost Studio</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderSuppliers(state, filters = {}) {
  const q = String(filters.supSearch || '').toLowerCase();
  const chan = filters.supChannel || 'ALL';
  const stat = filters.supStatus || 'ALL';

  const list = state.suppliers.filter((s) => {
    if (chan !== 'ALL' && s.channel !== chan) return false;
    if (stat !== 'ALL' && s.verificationStatus !== stat) return false;
    if (q && !`${s.id} ${s.name} ${s.city} ${s.categories.join(' ')} ${s.channel}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const rows = list.map((s) => {
    const docDone = Object.values(s.docs || {}).filter(Boolean).length;
    const docTotal = Object.keys(s.docs || {}).length;
    const avgScore = Math.round(Object.values(s.scorecard || {}).reduce((a, b) => a + b, 0) / 5);
    const quoteCount = state.quotes.filter((qt) => qt.supplierId === s.id).length;
    return `
      <tr class="row-click" data-action="open-supplier" data-id="${esc(s.id)}">
        <td>
          <div style="font-weight:600;">${esc(s.name)}</div>
          <div class="muted" style="font-size:11.5px;"><span class="mono">${esc(s.id)}</span> · ${esc(s.city)}, ${esc(s.country)}</div>
        </td>
        <td>
          <span class="badge">${esc(s.channel)}</span>
          <div class="muted" style="font-size:11px;margin-top:3px;">${esc(s.entityType)}</div>
        </td>
        <td>${statusBadge(s.verificationStatus)}</td>
        <td class="mono">${esc(s.incotermDefault)}</td>
        <td class="num">${s.leadTimeDays}d</td>
        <td class="num">${docDone}/${docTotal}</td>
        <td class="num">${avgScore}/100</td>
        <td class="num">${quoteCount}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="stack-md">
      <div class="panel-flush">
        <div class="panel-header">
          <div class="row" style="flex:1;">
            <input id="sup-search" class="input" style="max-width:260px;" placeholder="Search supplier, city, category..." value="${esc(filters.supSearch || '')}" />
            <select id="sup-channel" class="select-sm" style="width:auto;">
              <option value="ALL">All Channels</option>
              ${CHANNELS.map((c) => `<option value="${esc(c)}" ${chan === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              <option value="Direct / Export" ${chan === 'Direct / Export' ? 'selected' : ''}>Direct / Export</option>
            </select>
            <select id="sup-status" class="select-sm" style="width:auto;">
              <option value="ALL">All Status</option>
              ${['Verified', 'In Review', 'Unverified', 'Blocked'].map((st) => `<option value="${esc(st)}" ${stat === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}
            </select>
          </div>
          <button class="btn btn-primary btn-sm" data-action="new-supplier">+ Add CN Supplier</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Supplier / Cluster</th>
                <th>Channel / Identity</th>
                <th>Audit Status</th>
                <th>Incoterm</th>
                <th class="num">Lead Time</th>
                <th class="num">Docs</th>
                <th class="num">Score</th>
                <th class="num">Quotes</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="8" class="muted" style="text-align:center;padding:24px;">No suppliers match your filter.</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="row-between">
          <div>
            <div class="section-title">China-First Channel Policy</div>
            <p class="section-sub">Domestic Indian suppliers remain paused. Always distinguish a <strong>Marketplace Card</strong> (Alibaba/1688/Taobao/Temu) from an <strong>Audited Factory</strong> before placing deposits. Missing certificates count as open blockers.</p>
          </div>
          <div class="row">
            ${CHANNELS.map((c) => `<span class="badge">${esc(c)}</span>`).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

export function renderCatalog(state) {
  const d = state.settings.precision;
  const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);

  const cards = state.skus.map((sku) => {
    const quote = state.quotes.find((q) => q.id === sku.defaultQuoteId) || state.quotes.find((q) => q.skuId === sku.id);
    const sup = state.suppliers.find((s) => s.id === quote?.supplierId);
    const qty = sku.proposedQty || quote?.moq || 10;
    const econ = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: qty });
    const down = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: qty, shocks: state.settings.stressShocks });
    const g = evaluateGates({ sku, supplier: sup, quote, baseEcon: econ, downsideEcon: down, settings: state.settings, portfolio });

    return `
      <article class="sku-card" data-action="open-sku" data-id="${esc(sku.id)}">
        <div class="sku-thumb-wrap">
          ${sku.image ? `<img src="${esc(sku.image)}" alt="${esc(sku.title)}" loading="lazy" />` : ''}
          <span class="sku-id-tag">${esc(sku.id)}</span>
          <span class="sku-gate-corner">${statusBadge(g.overall === 'qualified' ? 'Qualified' : g.fails > 0 ? `${g.fails} Fail` : `${g.warns} Pending`)}</span>
        </div>
        <div class="sku-body">
          <div>
            <div class="micro-label">${esc(sku.category)} · HSN ${esc(sku.hsnCode || '-')}</div>
            <div class="sku-title" style="margin-top:3px;">${esc(sku.title)}</div>
          </div>
          <div class="muted" style="font-size:11.5px;">${esc(sup?.name || 'No supplier')} · ${esc(quote?.incoterm || '-')} · <span class="nowrap">MOQ <span class="mono">${quote?.moq ?? '-'}</span></span></div>
          <div class="sku-metrics-row">
            <div>
              <div class="sku-metric-label">Landed Eco / u ${sku.proposedQty ? '' : `<span class="text-warn">(at ${qty}u)</span>`}</div>
              <div class="sku-metric-val">${formatInr(econ.landedEconomicUnit, d)}</div>
            </div>
            <div>
              <div class="sku-metric-label">Target SP / Bench</div>
              <div class="sku-metric-val">${formatInr(econ.sellingPriceUnit, 2)} <span class="muted" style="font-size:10.5px;font-weight:400;">/ ${sku.indianBenchmarkInr ? '₹' + sku.indianBenchmarkInr : '-'}</span></div>
            </div>
            <div>
              <div class="sku-metric-label">Contribution / u</div>
              <div class="sku-metric-val ${econ.contributionUnit === null ? 'text-warn' : econ.contributionUnit >= toMicro(state.settings.gates.minContributionInr) ? 'text-pass' : 'text-fail'}">${formatInr(econ.contributionUnit, d)}</div>
            </div>
            <div>
              <div class="sku-metric-label">Net Margin %</div>
              <div class="sku-metric-val ${econ.marginPct === null ? 'text-warn' : econ.marginPct >= toMicro(state.settings.gates.minMarginPct) ? 'text-pass' : 'text-fail'}">${econ.marginPct !== null ? formatMicro(econ.marginPct, { decimals: 2, grouped: false }) + '%' : '-'}</div>
            </div>
          </div>
          <div class="muted" style="font-size:10.5px;">${esc(sku.evidenceTier)}</div>
        </div>
      </article>
    `;
  }).join('');

  return `
    <div class="stack-md">
      <div class="row-between">
        <div>
          <h2 class="section-title">China-First SKU Catalog (${state.skus.length})</h2>
          <p class="section-sub">Click any SKU to launch the micro-precision Landed-Cost Studio, 10/50/100 unit comparison & stress test</p>
        </div>
        <button class="btn btn-primary btn-sm" data-action="new-sku">+ Add SKU</button>
      </div>
      <div class="sku-grid">${cards}</div>
    </div>
  `;
}

export function renderRfqs(state) {
  const d = state.settings.precision;

  const sections = state.rfqs.map((rfq) => {
    const sku = state.skus.find((s) => s.id === rfq.skuId);
    const rfqQuotes = state.quotes.filter((q) => q.rfqId === rfq.id || q.skuId === rfq.skuId);

    const evaluated = rfqQuotes.map((q) => {
      const sup = state.suppliers.find((s) => s.id === q.supplierId);
      const econ = calculateUnitEconomics({ sku, quote: q, settings: state.settings, qtyOverride: rfq.targetQty });
      return { q, sup, econ };
    });

    const validEco = evaluated.filter((x) => x.econ.landedEconomicUnit !== null);
    const lowestEco = validEco.length > 0 ? validEco.reduce((min, x) => (x.econ.landedEconomicUnit < min.econ.landedEconomicUnit ? x : min), validEco[0]) : null;
    const lowestFob = validEco.length > 0 ? validEco.reduce((min, x) => (x.econ.baseFobInrBaseFx < min.econ.baseFobInrBaseFx ? x : min), validEco[0]) : null;
    const trapWarning = lowestEco && lowestFob && lowestEco.q.id !== lowestFob.q.id;

    const rows = evaluated.map(({ q, sup, econ }) => {
      const isWinner = lowestEco && q.id === lowestEco.q.id;
      const isTrap = trapWarning && lowestFob && q.id === lowestFob.q.id;
      return `
        <tr class="${isWinner ? 'row-highlight' : isTrap ? 'row-danger' : ''}">
          <td style="min-width:170px;">
            <div style="font-weight:600;">${esc(sup?.name || '-')} ${isWinner ? '<span class="badge pass">Best Landed</span>' : ''} ${isTrap ? '<span class="badge fail">Sticker Trap</span>' : ''}</div>
            <div class="muted" style="font-size:11px;"><span class="mono">${esc(q.id)}</span> · <strong>${esc(q.incoterm)}</strong> · ${esc(sup?.channel)} · ${esc(q.label)}</div>
          </td>
          <td class="num">${formatFx(econ.unitPriceForeignMicro, q.currency, 4)}</td>
          <td class="num">${formatInr(econ.baseFobInrBaseFx, d)}</td>
          <td class="num">${formatInr(econ.fxSpreadInrUnit + econ.wireFeeInrUnit + econ.exwPickupInrUnit, d)}</td>
          <td class="num ${econ.isVolumetricPenalty ? 'text-fail' : ''}">
            ${formatInr(econ.baseFreightUnit, d)}
            ${econ.isVolumetricPenalty ? `<div style="font-size:10px;">vol ${formatMicro(econ.volWeightKg, { decimals: 3 })}kg (+${formatInr(econ.volPenaltyInrUnit, 2)})</div>` : ''}
          </td>
          <td class="num">${formatInr((econ.bcdUnit ?? 0n) + (econ.swsUnit ?? 0n) + (econ.chaFeeInrUnit ?? 0n), d)}</td>
          <td class="num" style="font-weight:700;">${formatInr(econ.landedEconomicUnit, d)}</td>
          <td class="num ${econ.contributionUnit >= 0n ? 'text-pass' : 'text-fail'}">${formatInr(econ.contributionUnit, d)}</td>
          <td class="nowrap">${statusBadge(q.status)}</td>
          <td>
            <div style="display:flex;flex-direction:column;gap:4px;">
              ${canAwardQuote(state.authProfile) ? `<button class="btn btn-secondary btn-xs" data-action="award-quote" data-id="${esc(q.id)}" data-sku="${esc(rfq.skuId)}" data-qty="${rfq.targetQty}">Award</button>` : `<span class="muted" style="font-size:10px;">Admin awards</span>`}
              ${q.status !== 'Awarded' || canAwardQuote(state.authProfile) ? `<button class="btn btn-ghost btn-xs" data-action="edit-quote" data-id="${esc(q.id)}">Edit</button>` : ''}
            </div>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="panel-flush">
        <div class="panel-header">
          <div>
            <div class="row">
              <span class="mono" style="font-weight:700;color:var(--accent);">${esc(rfq.id)}</span>
              <span class="badge">${esc(rfq.skuId)}</span>
              ${statusBadge(rfq.status)}
            </div>
            <h2 class="section-title" style="margin-top:4px;">${esc(rfq.title)}</h2>
            <p class="section-sub">Normalized at <strong>${rfq.targetQty} units</strong> · Target ${esc(rfq.targetIncoterms)} · Due ${esc(rfq.deadline)}</p>
          </div>
          <div class="row">
            <button class="btn btn-secondary btn-sm" data-action="open-rfq-brief" data-id="${esc(rfq.id)}">EN / 中文 RFQ Brief</button>
            <button class="btn btn-primary btn-sm" data-action="new-quote" data-rfq="${esc(rfq.id)}" data-sku="${esc(rfq.skuId)}">+ Log Quote</button>
          </div>
        </div>
        ${trapWarning ? `
          <div style="padding:9px 18px;background:var(--fail-bg);border-bottom:1px solid var(--fail-border);font-size:12px;color:#7f1d1d;">
            <strong>Sticker-Price Trap Caught:</strong> ${esc(lowestFob.q.id)} looks cheapest at FOB (${formatInr(lowestFob.econ.baseFobInrBaseFx, d)}), but <strong>${esc(lowestEco.q.id)} wins by ${formatInr(lowestFob.econ.landedEconomicUnit - lowestEco.econ.landedEconomicUnit, d)}/unit</strong> after EXW pickup, volumetric freight penalty, FX spread & clearance!
          </div>
        ` : ''}
        <div class="table-wrap">
          <table class="data-table compact">
            <thead>
              <tr>
                <th>Supplier / Quote</th>
                <th class="num">Unit FX</th>
                <th class="num">FOB</th>
                <th class="num">FX+Wire</th>
                <th class="num">Freight</th>
                <th class="num">Duty+CHA</th>
                <th class="num">Landed/u</th>
                <th class="num">Contrib/u</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="10" class="muted" style="text-align:center;padding:20px;">No quotes logged yet.</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="stack-lg">
      <div class="row-between">
        <div>
          <h2 class="section-title">Apples-to-Apples RFQ Comparison</h2>
          <p class="section-sub">Automatically normalizes USD/CNY, EXW/FOB/DDP, carton volumetric weight, wire fees & customs duty into true landed ₹/unit</p>
        </div>
        <button class="btn btn-primary btn-sm" data-action="new-rfq">+ New RFQ</button>
      </div>
      ${sections}
    </div>
  `;
}

export function renderPos(state) {
  const d = state.settings.precision;
  const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);

  const rows = state.pos.map((po) => {
    const sku = state.skus.find((s) => s.id === po.skuId);
    const quote = state.quotes.find((q) => q.id === po.quoteId);
    const sup = state.suppliers.find((s) => s.id === po.supplierId);
    const econ = sku && quote ? calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: po.qty }) : null;
    const depositMicro = econ?.fobInrUnit ? mulMicro(mulMicro(econ.fobInrUnit, toMicro(po.qty)), toMicro(0.3)) : null;

    return `
      <tr class="${po.status === 'Cancelled' ? 'muted' : ''}">
        <td class="nowrap">
          <div style="font-weight:700;" class="mono">${esc(po.id)}</div>
          <div class="muted" style="font-size:11px;">ETA ${esc(po.eta || '-')}</div>
        </td>
        <td>
          <div style="font-weight:600;">${esc(sku?.id)} - ${esc(sku?.title || '-')}</div>
          <div class="muted" style="font-size:11.5px;">${esc(sup?.name || '-')} · ${esc(po.incoterm || '')}</div>
        </td>
        <td class="num">
          <input type="number" min="1" max="500" class="input mono po-qty-input" data-po-id="${esc(po.id)}" value="${po.qty}" style="width:74px;padding:4px 6px;text-align:right;" ${po.status === 'Cancelled' ? 'disabled' : ''} />
          ${quote?.moq && po.qty < quote.moq ? `<div class="text-fail" style="font-size:10px;">Below MOQ ${quote.moq}</div>` : ''}
        </td>
        <td class="num">${formatInr(econ?.landedCashUnit, d)}</td>
        <td class="num" style="font-weight:600;">${formatInr(econ?.pilotCashTotal, d)}</td>
        <td class="num">${formatInr(depositMicro, d)}</td>
        <td>
          <select class="select-sm po-status-select" data-po-id="${esc(po.id)}" style="width:auto;" ${!canPromotePo(state.authProfile) && !['Draft', 'Compliance Gate'].includes(po.status) ? 'disabled' : ''}>
            ${PO_STAGES.map((st) => {
              const adminOnlyStage = !['Draft', 'Compliance Gate'].includes(st);
              const disabledOpt = adminOnlyStage && !canPromotePo(state.authProfile) && st !== po.status;
              return `<option value="${esc(st)}" ${po.status === st ? 'selected' : ''} ${disabledOpt ? 'disabled' : ''}>${esc(st)}${disabledOpt ? ' (Admin)' : ''}</option>`;
            }).join('')}
          </select>
        </td>
        <td>
          <button class="btn btn-secondary btn-xs" data-action="open-po" data-id="${esc(po.id)}">Details</button>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="stack-md">
      <div class="panel" style="${portfolio.capBreached ? 'border-color:var(--fail-border);background:var(--fail-bg);' : ''}">
        <div class="row-between">
          <div>
            <div class="micro-label">${portfolio.capBreached ? 'HARD CAP BREACHED: APPROVAL BLOCKED' : 'Pilot Aggregate Cap Guard: Active'}</div>
            <div style="font-size:15px;font-weight:700;margin-top:3px;" class="mono">
              ${portfolio.totalUnits} / ${portfolio.maxUnits} units &nbsp;·&nbsp; ${formatInr(portfolio.totalCashMicro, d)} / ₹100,000.000
            </div>
            <div class="muted" style="font-size:12px;margin-top:2px;">Total cash includes EXW/FOB, FX spread, wire fees, freight, BCD/SWS, CHA, packaging, delivery, CAC, RTO reserve <strong>AND recoverable IGST</strong>.</div>
          </div>
          <button class="btn btn-primary btn-sm" data-action="new-po">+ Draft PO</button>
        </div>
      </div>

      <div class="panel-flush">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>PO #</th>
                <th>SKU / Supplier</th>
                <th class="num">Pilot Qty</th>
                <th class="num">Landed Cash/u</th>
                <th class="num">Total Cash Outlay</th>
                <th class="num">30% Deposit</th>
                <th>Lifecycle Stage</th>
                <th>Sheet</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function renderSettings(state) {
  const s = state.settings;
  const auditRows = state.auditLog.slice(0, 40).map((a) => `
    <tr>
      <td class="mono" style="font-size:11px;white-space:nowrap;">${esc(a.ts.replace('T', ' ').slice(0, 19))}</td>
      <td>${esc(a.actor)}</td>
      <td style="font-weight:500;">${esc(a.action)}</td>
      <td class="mono" style="font-size:11.5px;">${esc(a.target)}</td>
      <td class="mono" style="font-size:11.5px;">${esc(a.delta)}</td>
    </tr>
  `).join('');

  return `
    <div class="stack-lg">
      <div class="split-equal">
        <form id="settings-form" class="panel stack-md">
          <div class="row-between">
            <div>
              <h2 class="section-title">Global FX, Customs & Cost Assumptions</h2>
              <p class="section-sub">${canEditSettings(state.authProfile) ? 'Changes recalculate every SKU, quote comparison & PO cap instantly' : 'Read-only for Buyer Analyst. Only Buyer Admin can edit global assumptions.'}</p>
            </div>
            ${canEditSettings(state.authProfile) ? '<button type="submit" class="btn btn-primary btn-sm">Apply & Recalculate</button>' : '<span class="badge warn">Admin Only</span>'}
          </div>

          <div class="micro-label">FX & Remittance</div>
          <div class="field-grid">
            <div class="field"><label>USD / INR Base</label><input name="fx.usdInr" class="input mono" value="${esc(s.fx.usdInr)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>CNY / INR Base</label><input name="fx.cnyInr" class="input mono" value="${esc(s.fx.cnyInr)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>Bank FX Spread %</label><input name="fx.bankSpreadPct" class="input mono" value="${esc(s.fx.bankSpreadPct)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>Wire / SWIFT Fee (₹/PO)</label><input name="fx.wireFeeInr" class="input mono" value="${esc(s.fx.wireFeeInr)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>Vol Divisor (cm³/kg)</label><input name="logistics.volumetricDivisor" class="input mono" value="${esc(s.logistics.volumetricDivisor)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>Default EXW Pickup (₹)</label><input name="logistics.defaultExwPickupInr" class="input mono" value="${esc(s.logistics.defaultExwPickupInr)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
          </div>

          <div class="micro-label">Customs & Taxes (India)</div>
          <div class="field-grid">
            <div class="field"><label>Notional Ins. %</label><input name="customs.defaultInsurancePct" class="input mono" value="${esc(s.customs.defaultInsurancePct)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>SWS (% of BCD)</label><input name="customs.swsPctOfBcd" class="input mono" value="${esc(s.customs.swsPctOfBcd)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>Default CHA Fee (₹)</label><input name="logistics.defaultChaFeeInr" class="input mono" value="${esc(s.logistics.defaultChaFeeInr)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
          </div>
          <label class="check-item">
            <span><strong>ITC Eligible (Registered GST)</strong>: subtract IGST from Economic COGS (still counted in ₹100k Cash Cap!)</span>
            <input type="checkbox" name="customs.itcEligible" ${s.customs.itcEligible ? 'checked' : ''} ${canEditSettings(state.authProfile) ? '' : 'disabled'} />
          </label>

          <div class="micro-label">Downside Stress Shocks</div>
          <div class="field-grid">
            <div class="field"><label>FX Shock (+%)</label><input name="stressShocks.fxPct" class="input mono" value="${esc(s.stressShocks.fxPct)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>Freight Shock (+%)</label><input name="stressShocks.freightPct" class="input mono" value="${esc(s.stressShocks.freightPct)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>Selling Price Shock (%)</label><input name="stressShocks.sellingPricePct" class="input mono" value="${esc(s.stressShocks.sellingPricePct)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>CAC Shock (+%)</label><input name="stressShocks.cacPct" class="input mono" value="${esc(s.stressShocks.cacPct)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
            <div class="field"><label>RTO Shock (+pp)</label><input name="stressShocks.rtoPp" class="input mono" value="${esc(s.stressShocks.rtoPp)}" ${canEditSettings(state.authProfile) ? '' : 'disabled'} /></div>
          </div>

          <div class="muted" style="font-size:11.5px;">${esc(s.fx.sourceNote)}</div>
        </form>

        <div class="stack-md">
          <div class="panel stack-sm">
            <h2 class="section-title">Cloud Persistence & Security Rules</h2>
            <p class="section-sub">Backed by Firebase Authentication and Firestore with server-enforced RBAC rules isolating suppliers strictly to their assigned records.</p>
            <div class="row" style="margin-top:6px;">
              <button class="btn btn-secondary btn-sm" id="btn-export-json">Export JSON Backup</button>
              <button class="btn btn-secondary btn-sm" data-action="open-schema">Firestore Schema</button>
              ${canEditSettings(state.authProfile) ? '<button class="btn btn-danger btn-sm" id="btn-reset-demo">Reset Baseline Seed</button>' : ''}
            </div>
          </div>

          <div class="panel stack-sm">
            <h2 class="section-title">Hard Policy Gates (Read-Only Spec)</h2>
            <div class="ledger-row"><span>Aggregate Pilot Unit Cap</span><span class="mono">≤ ${s.gates.maxPilotUnits} units</span></div>
            <div class="ledger-row"><span>Aggregate Pilot Cash Cap (incl. IGST)</span><span class="mono">≤ ₹${s.gates.maxPilotCashInr}</span></div>
            <div class="ledger-row"><span>Target Retail Band</span><span class="mono">₹${s.gates.priceMinInr} – ₹${s.gates.priceMaxInr}</span></div>
            <div class="ledger-row"><span>Min Contribution / Unit</span><span class="mono">≥ ₹${s.gates.minContributionInr}</span></div>
            <div class="ledger-row"><span>Min Net Margin (vs Net Rev ex-GST)</span><span class="mono">≥ ${s.gates.minMarginPct}%</span></div>
            <div class="ledger-row"><span>Downside Stress Contribution</span><span class="mono">≥ ₹0.000</span></div>
          </div>
        </div>
      </div>

      <div class="panel-flush">
        <div class="panel-header">
          <div>
            <h2 class="section-title">Immutable Prototype Audit Log</h2>
            <p class="section-sub">Tracks every assumption edit, quote change, gate decision & supplier action</p>
          </div>
          <span class="badge">${state.auditLog.length} events</span>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Timestamp (UTC)</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Delta / Note</th>
              </tr>
            </thead>
            <tbody>${auditRows}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

/**
 * STRICTLY ISOLATED SUPPLIER PORTAL VIEW
 * Suppliers NEVER see M2Commerce selling price, margin, CAC, RTO, pilot budget, or rival quotes!
 */
export function renderSupplierPortal(state, tab = 'sup-home') {
  const supId = state.settings.previewSupplierId;
  const sup = state.suppliers.find((s) => s.id === supId) || state.suppliers[0];
  if (!sup) {
    return `<div class="panel"><h2 class="section-title">No Supplier Record Assigned</h2><p class="section-sub">Ask a Buyer Admin to bind your account to an active supplier ID under Access & Roles.</p></div>`;
  }
  const myQuotes = state.quotes.filter((q) => q.supplierId === sup.id);
  const myPos = state.pos.filter((p) => p.supplierId === sup.id);
  const relevantRfqIds = new Set([...myQuotes.map((q) => q.rfqId), ...myPos.map((p) => p.rfqId)]);
  const myRfqs = state.rfqs.filter((r) => relevantRfqIds.has(r.id) || (Array.isArray(r.invitedSupplierIds) && r.invitedSupplierIds.includes(sup.id)));

  const docEntries = [
    ['businessLicense', 'Business License (营业执照)'],
    ['exportLicense', 'Export Registration / Record'],
    ['materialCert', 'Food-Contact / RoHS / Safety Test Report'],
    ['ipClearance', 'Design Ownership / IP Declaration'],
    ['labelingSpec', 'Neutral Packaging & India MRP Label Space'],
    ['bisQcoChecked', 'Applicable BIS / QCO Confirmation'],
  ];

  if (tab === 'sup-rfqs') {
    return `
      <div class="stack-md">
        <div class="panel">
          <h2 class="section-title">Assigned RFQs: ${esc(sup.name)}</h2>
          <p class="section-sub">Submit or revise exact tier price, MOQ, gross packed weight and outer carton L×W×H. M2Commerce internal pricing is hidden.</p>
        </div>
        ${myRfqs.length === 0 ? '<div class="panel muted">No RFQs currently assigned to this supplier.</div>' : myRfqs.map((r) => {
          const sku = state.skus.find((s) => s.id === r.skuId);
          const q = myQuotes.find((x) => x.rfqId === r.id);
          return `
            <div class="panel stack-sm">
              <div class="row-between">
                <div>
                  <span class="mono" style="font-weight:700;color:var(--accent);">${esc(r.id)}</span>
                  <strong style="margin-left:8px;">${esc(r.title)}</strong>
                </div>
                ${statusBadge(q ? q.status : 'Awaiting Quote')}
              </div>
              <div class="muted" style="font-size:12.5px;">${esc(r.requirements)}</div>
              <div class="row" style="font-size:12px;">
                <span>Target Qty: <strong class="mono">${r.targetQty}</strong></span>
                <span>Incoterm: <strong>${esc(r.targetIncoterms)}</strong></span>
                <span>Deadline: <strong class="mono">${esc(r.deadline)}</strong></span>
                <span>SKU Ref: <strong class="mono">${esc(r.skuId || sku?.id || '')}</strong>${r.skuTitle ? ` (${esc(r.skuTitle)})` : ''}</span>
              </div>
              <div class="row" style="margin-top:6px;">
                ${q ? `<button class="btn btn-primary btn-sm" data-action="edit-quote" data-id="${esc(q.id)}">Update My Quote (${esc(q.id)})</button>` : `<button class="btn btn-primary btn-sm" data-action="new-quote" data-rfq="${esc(r.id)}" data-sku="${esc(r.skuId)}">Submit Quote</button>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  if (tab === 'sup-pos') {
    return `
      <div class="panel-flush">
        <div class="panel-header">
          <div>
            <h2 class="section-title">My Purchase Orders: ${esc(sup.name)}</h2>
            <p class="section-sub">Buyer-approved draft/active orders assigned solely to your factory</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>PO #</th><th>Product</th><th class="num">Qty</th><th>Incoterm</th><th class="num">Unit FX</th><th>Status</th><th>ETA</th></tr>
            </thead>
            <tbody>
              ${myPos.length === 0 ? '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px;">No purchase orders yet.</td></tr>' : myPos.map((po) => {
                const sku = state.skus.find((s) => s.id === po.skuId);
                const q = myQuotes.find((x) => x.id === po.quoteId);
                return `
                  <tr>
                    <td class="mono" style="font-weight:700;">${esc(po.id)}</td>
                    <td>${esc(po.skuTitle || sku?.title || po.skuId)}</td>
                    <td class="num">${po.qty}</td>
                    <td>${esc(po.incoterm)}</td>
                    <td class="num">${q ? formatFx(toMicro(q.unitPrice), q.currency, 4) : '-'}</td>
                    <td>${statusBadge(po.status)}</td>
                    <td class="mono">${esc(po.eta)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  if (tab === 'sup-docs') {
    return `
      <div class="panel stack-md">
        <div>
          <h2 class="section-title">Compliance Document Checklist: ${esc(sup.name)}</h2>
          <p class="section-sub">Upload slots will connect to Cloud Storage when backend is linked. Prototype allows toggling checklist readiness.</p>
        </div>
        <div class="stack-sm">
          ${docEntries.map(([key, label]) => `
            <label class="check-item">
              <span>${esc(label)}</span>
              <input type="checkbox" class="sup-doc-toggle" data-sup-id="${esc(sup.id)}" data-doc-key="${esc(key)}" ${sup.docs?.[key] ? 'checked' : ''} />
            </label>
          `).join('')}
        </div>
      </div>
    `;
  }

  // Supplier Home
  const docsDone = Object.values(sup.docs || {}).filter(Boolean).length;
  return `
    <div class="stack-md">
      <div class="kpi-grid">
        <div class="kpi-card"><div class="micro-label">Verification Status</div><div style="margin-top:10px;">${statusBadge(sup.verificationStatus)}</div><div class="kpi-foot">${esc(sup.entityType)}</div></div>
        <div class="kpi-card"><div class="micro-label">Assigned RFQs</div><div class="kpi-value">${myRfqs.length}</div><div class="kpi-foot">Active quote requests</div></div>
        <div class="kpi-card"><div class="micro-label">Active POs</div><div class="kpi-value">${myPos.length}</div><div class="kpi-foot">Isolated to your account</div></div>
        <div class="kpi-card"><div class="micro-label">Compliance Docs</div><div class="kpi-value">${docsDone} / 6</div><div class="kpi-foot">Required prior to deposit</div></div>
      </div>
      <div class="panel stack-sm">
        <h2 class="section-title">Welcome, ${esc(sup.name)}</h2>
        <p class="section-sub">Data-Isolation Guarantee: This restricted external supplier workspace exposes <strong>only</strong> your assigned RFQs, purchase orders, carton specifications, and compliance checklist. Buyer retail prices, margins, marketing spend, competitor bids, and aggregate budgets are never transmitted to supplier accounts.</p>
        <div class="row" style="margin-top:8px;">
          <button class="btn btn-primary btn-sm" data-action="nav" data-id="sup-rfqs">View Assigned RFQs</button>
          <button class="btn btn-secondary btn-sm" data-action="nav" data-id="sup-docs">Complete Compliance Checklist</button>
        </div>
      </div>
    </div>
  `;
}

/**
 * DRAWER RENDERERS
 */
export function renderSkuDrawer(state, skuId, selectedQuoteId = null) {
  const sku = state.skus.find((s) => s.id === skuId);
  if (!sku) return '<div class="muted">SKU not found.</div>';
  const d = state.settings.precision;
  const skuQuotes = state.quotes.filter((q) => q.skuId === sku.id);
  const quote = skuQuotes.find((q) => q.id === (selectedQuoteId || sku.defaultQuoteId)) || skuQuotes[0];
  const sup = state.suppliers.find((s) => s.id === quote?.supplierId);
  const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);

  const qty = sku.proposedQty || quote?.moq || 10;
  const econ = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: qty });
  const down = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: qty, shocks: state.settings.stressShocks });
  const gateRes = evaluateGates({ sku, supplier: sup, quote, baseEcon: econ, downsideEcon: down, settings: state.settings, portfolio });

  const tiers = [10, 50, 100].map((tq) => {
    const te = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: tq });
    const td = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: tq, shocks: state.settings.stressShocks });
    const moqOk = quote?.moq ? tq >= quote.moq : false;
    const capOk = te.pilotCashTotal !== null && te.pilotCashTotal <= toMicro(state.settings.gates.maxPilotCashInr);
    return `
      <tr>
        <td class="mono" style="font-weight:700;">${tq} u</td>
        <td class="num">${formatFx(te.unitPriceForeignMicro, te.currency, 4)}</td>
        <td class="num">${formatInr(te.landedEconomicUnit, d)}</td>
        <td class="num ${te.contributionUnit >= toMicro(state.settings.gates.minContributionInr) ? 'text-pass' : 'text-fail'}">${formatInr(te.contributionUnit, d)}</td>
        <td class="num ${td.contributionUnit >= 0n ? 'text-pass' : 'text-fail'}">${formatInr(td.contributionUnit, d)}</td>
        <td class="num ${!capOk ? 'text-fail' : ''}">${formatInr(te.pilotCashTotal, 2)}</td>
        <td>${!moqOk ? '<span class="badge fail">Under MOQ</span>' : !capOk ? '<span class="badge fail">&gt; ₹100k</span>' : '<span class="badge pass">Feasible</span>'}</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="stack-md">
      <div class="row" style="gap:14px;align-items:flex-start;">
        ${sku.image ? `<img src="${esc(sku.image)}" alt="${esc(sku.title)}" style="width:84px;height:84px;border-radius:8px;object-fit:cover;border:1px solid var(--border);" />` : ''}
        <div style="flex:1;min-width:200px;">
          <div class="row">${statusBadge(gateRes.overall === 'qualified' ? 'Qualified' : gateRes.fails > 0 ? `${gateRes.fails} Gate Failures` : `${gateRes.warns} Pending`)} <span class="badge">HSN ${esc(sku.hsnCode || '-')}</span></div>
          <div style="font-size:12px;color:var(--text-secondary);margin-top:6px;">${esc(sku.complianceNotes || '')}</div>
          <div class="muted" style="font-size:11px;margin-top:4px;">Benchmark: ${esc(sku.benchmarkNote || '-')}</div>
        </div>
      </div>

      ${skuQuotes.length > 1 ? `
        <div class="field">
          <label>Active Supplier Quote Scenario</label>
          <select id="drawer-quote-switch" class="select-sm" data-sku-id="${esc(sku.id)}">
            ${skuQuotes.map((q) => {
              const s = state.suppliers.find((x) => x.id === q.supplierId);
              return `<option value="${esc(q.id)}" ${q.id === quote?.id ? 'selected' : ''}>${esc(q.id)} - ${esc(s?.name)} (${esc(q.incoterm)}, ${esc(q.currency)} ${esc(q.unitPrice ?? '?')})</option>`;
            }).join('')}
          </select>
        </div>
      ` : ''}

      <div class="panel" style="background:var(--surface-subtle);">
        <div class="row-between" style="margin-bottom:8px;">
          <div class="micro-label">Exact Paisa-by-Paisa Waterfall (Net Rev ex-GST = ${formatInr(econ.netRevenueUnit, d)})</div>
          <span class="mono" style="font-size:10.5px;color:var(--pass);">Δ Recon: ${econ.reconciliationDeltaMicro !== null ? formatInr(econ.reconciliationDeltaMicro, 6) : '-'}</span>
        </div>
        ${buildWaterfallHtml(econ, d)}
      </div>

      <div class="gate-grid">
        ${gateRes.gates.map((g) => `
          <div class="gate-cell ${g.status}">
            <div class="gate-cell-head"><span>${esc(g.label)}</span><span>${g.status === 'pass' ? '✓' : g.status === 'fail' ? '✕' : '○'}</span></div>
            <div class="gate-cell-val">${esc(g.detail)}</div>
          </div>
        `).join('')}
      </div>

      <form id="sku-econ-form" class="panel stack-sm" data-sku-id="${esc(sku.id)}" data-quote-id="${esc(quote?.id || '')}">
        <div class="row-between">
          <div class="section-title">Live Precision Inputs (Every 0.001¢ Counts)</div>
          <button type="submit" class="btn btn-primary btn-xs">Save & Recalculate</button>
        </div>
        <div class="field-grid">
          <div class="field"><label>Proposed Pilot Qty</label><input name="proposedQty" type="number" min="1" max="500" class="input mono" value="${esc(qty)}" /></div>
          <div class="field"><label>Unit Price (${esc(quote?.currency || 'USD')})</label><input name="unitPrice" class="input mono" value="${esc(quote?.unitPrice ?? '')}" placeholder="null" /></div>
          <div class="field"><label>Supplier MOQ</label><input name="moq" type="number" class="input mono" value="${esc(quote?.moq ?? '')}" placeholder="null" /></div>
          <div class="field"><label>Gross Weight (g)</label><input name="packedWeightGrams" type="number" class="input mono" value="${esc(quote?.packedWeightGrams ?? sku.packedWeightGrams ?? '')}" placeholder="null" /></div>
          <div class="field"><label>Box L×W×H (cm)</label>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;">
              <input name="lengthCm" class="input mono" style="padding:7px 5px;" value="${esc(quote?.lengthCm ?? sku.lengthCm ?? '')}" placeholder="L" />
              <input name="widthCm" class="input mono" style="padding:7px 5px;" value="${esc(quote?.widthCm ?? sku.widthCm ?? '')}" placeholder="W" />
              <input name="heightCm" class="input mono" style="padding:7px 5px;" value="${esc(quote?.heightCm ?? sku.heightCm ?? '')}" placeholder="H" />
            </div>
          </div>
          <div class="field"><label>Freight (₹/kg)</label><input name="freightRatePerKgInr" class="input mono" value="${esc(quote?.freightRatePerKgInr ?? '')}" /></div>
          <div class="field"><label>Target Selling Price (₹)</label><input name="sellingPriceInr" class="input mono" value="${esc(sku.sellingPriceInr ?? '')}" placeholder="null" /></div>
          <div class="field"><label>BCD %</label><input name="bcdPct" class="input mono" value="${esc(sku.bcdPct ?? '')}" /></div>
          <div class="field"><label>IGST / Out GST %</label><input name="igstPct" class="input mono" value="${esc(sku.igstPct ?? '')}" /></div>
          <div class="field"><label>Packaging (₹/u)</label><input name="packagingInr" class="input mono" value="${esc(sku.packagingInr ?? '')}" placeholder="null" /></div>
          <div class="field"><label>India Ship (₹/u)</label><input name="deliveryInr" class="input mono" value="${esc(sku.deliveryInr ?? '')}" placeholder="null" /></div>
          <div class="field"><label>CAC / Ad Spend (₹/u)</label><input name="cacInr" class="input mono" value="${esc(sku.cacInr ?? '')}" placeholder="null" /></div>
          <div class="field"><label>Mktplace Fee %</label><input name="marketplaceFeePct" class="input mono" value="${esc(sku.marketplaceFeePct ?? '')}" /></div>
          <div class="field"><label>RTO Rate %</label><input name="rtoRatePct" class="input mono" value="${esc(sku.rtoRatePct ?? '')}" /></div>
          <div class="field"><label>Defect Buffer %</label><input name="defectRatePct" class="input mono" value="${esc(sku.defectRatePct ?? '')}" /></div>
        </div>
      </form>

      <div class="panel">
        <div class="section-title" style="margin-bottom:8px;">Exact Unit Ledger Breakdown (${qty} units · ${esc(quote?.incoterm || '-')})</div>
        <div class="ledger-row"><span>FOB Base (${formatFx(econ.unitPriceForeignMicro, econ.currency, 4)} × ${formatMicro(econ.fxBaseMicro, { decimals: 4 })})</span><span class="mono">${formatInr(econ.baseFobInrBaseFx, d)}</span></div>
        <div class="ledger-row sub"><span>Bank FX Spread (${formatMicro(econ.fxSpreadPctMicro, { decimals: 2 })}%)</span><span class="mono">${formatInr(econ.fxSpreadInrUnit, d)}</span></div>
        <div class="ledger-row sub"><span>Wire Fee + EXW Pickup + QC (amortized / ${qty}u)</span><span class="mono">${formatInr(econ.wireFeeInrUnit + econ.exwPickupInrUnit + econ.inspectionFeeInrUnit, d)}</span></div>
        <div class="ledger-row"><span>Freight (chg ${formatMicro(econ.chargeableWeightKg, { decimals: 3 })}kg ${econ.isVolumetricPenalty ? '⚠ VOL' : 'actual'})</span><span class="mono">${formatInr(econ.baseFreightUnit, d)}</span></div>
        <div class="ledger-row sub"><span>Notional Insurance (${esc(state.settings.customs.defaultInsurancePct)}%)</span><span class="mono">${formatInr(econ.insuranceUnit, d)}</span></div>
        <div class="ledger-row"><span>Customs: BCD + SWS (10% of BCD)</span><span class="mono">${formatInr((econ.bcdUnit ?? 0n) + (econ.swsUnit ?? 0n), d)}</span></div>
        <div class="ledger-row sub"><span>IGST Payable at Customs (${econ.itcEligible ? 'ITC recoverable, cash outlay!' : 'non-recoverable cost'})</span><span class="mono">${formatInr(econ.igstUnit, d)}</span></div>
        <div class="ledger-row sub"><span>CHA Clearance (amortized / ${qty}u)</span><span class="mono">${formatInr(econ.chaFeeInrUnit, d)}</span></div>
        <div class="ledger-row total"><span>Landed Cash Outlay / unit (incl. IGST)</span><span class="mono">${formatInr(econ.landedCashUnit, d)}</span></div>
        <div class="ledger-row"><span>Landed Economic Cost / unit (post-ITC)</span><span class="mono" style="font-weight:700;">${formatInr(econ.landedEconomicUnit, d)}</span></div>
        <div class="ledger-row"><span>Net Revenue (SP ex-GST)</span><span class="mono">${formatInr(econ.netRevenueUnit, d)}</span></div>
        <div class="ledger-row sub"><span>Packaging + Delivery + Marketplace + Gateway</span><span class="mono">${formatInr((econ.packagingUnit ?? 0n) + (econ.deliveryUnit ?? 0n) + (econ.marketplaceFeeUnit ?? 0n) + (econ.paymentGatewayUnit ?? 0n), d)}</span></div>
        <div class="ledger-row sub"><span>CAC + RTO Reserve + Defect Reserve</span><span class="mono">${formatInr((econ.cacUnit ?? 0n) + (econ.rtoReserveUnit ?? 0n) + (econ.defectReserveUnit ?? 0n), d)}</span></div>
        <div class="ledger-row total">
          <span>Base Contribution / unit (${econ.marginPct !== null ? formatMicro(econ.marginPct, { decimals: 2, grouped: false }) + '%' : '-'})</span>
          <span class="mono ${econ.contributionUnit >= 0n ? 'text-pass' : 'text-fail'}">${formatInr(econ.contributionUnit, d)}</span>
        </div>
        <div class="ledger-row"><span>Downside Stress Contribution / unit</span><span class="mono ${down.contributionUnit >= 0n ? 'text-pass' : 'text-fail'}">${formatInr(down.contributionUnit, d)}</span></div>
        <div class="ledger-row"><span>Exact Break-Even Selling Price (incl. GST)</span><span class="mono">${formatInr(econ.breakEvenSpUnit, d)}</span></div>
        <div class="ledger-row"><span>Total Hidden Leakage (FX+Wire+Vol+Ins+SWS+RTO+Def)</span><span class="mono text-warn">${formatInr(econ.totalHiddenLeakageUnit, d)}</span></div>
      </div>

      <div class="panel-flush">
        <div class="panel-header"><div class="section-title">10 / 50 / 100-Unit Feasibility Comparison</div></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Qty</th><th class="num">FX/u</th><th class="num">Landed Eco</th><th class="num">Contrib/u</th><th class="num">Downside</th><th class="num">Cash Outlay</th><th>Gate</th></tr></thead>
            <tbody>${tiers}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function renderSupplierDrawer(state, supId) {
  const sup = state.suppliers.find((s) => s.id === supId);
  if (!sup) return '<div class="muted">Supplier not found.</div>';
  const docEntries = [
    ['businessLicense', 'Business License (营业执照)'],
    ['exportLicense', 'Export Registration / Record'],
    ['materialCert', 'Food-Contact / RoHS / Safety Test Report'],
    ['ipClearance', 'Design Ownership / IP Declaration'],
    ['labelingSpec', 'Neutral Packaging & India MRP Label Spec'],
    ['bisQcoChecked', 'BIS / QCO Applicability Cleared'],
  ];

  return `
    <form id="supplier-edit-form" class="stack-md" data-sup-id="${esc(sup.id)}">
      <div class="row-between">
        <div class="row">${statusBadge(sup.verificationStatus)} <span class="badge">${esc(sup.channel)}</span> <span class="badge">${esc(sup.entityType)}</span></div>
        ${sup.listingUrl ? `<a href="${esc(sup.listingUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-xs">Open Evidence ↗</a>` : ''}
      </div>

      <div class="field-grid-2">
        <div class="field"><label>Supplier Name</label><input name="name" class="input" value="${esc(sup.name)}" /></div>
        <div class="field"><label>City / Cluster</label><input name="city" class="input" value="${esc(sup.city)}" /></div>
        <div class="field"><label>Entity Type</label>
          <select name="entityType" class="select">
            ${['Verified Factory', 'Manufacturer (Self-Declared)', 'Trading Company', 'Marketplace Card'].map((t) => `<option ${sup.entityType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Audit Status</label>
          <select name="verificationStatus" class="select">
            ${['Verified', 'In Review', 'Unverified', 'Blocked'].map((t) => `<option ${sup.verificationStatus === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Default Incoterm</label><select name="incotermDefault" class="select">${['FOB', 'EXW', 'CIF', 'DDP'].map((t) => `<option ${sup.incotermDefault === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Lead Time (days)</label><input name="leadTimeDays" type="number" class="input mono" value="${esc(sup.leadTimeDays)}" /></div>
      </div>

      <div class="field"><label>Payment Terms</label><input name="paymentTerms" class="input" value="${esc(sup.paymentTerms)}" /></div>
      <div class="field"><label>Notes / Evidence Provenance</label><textarea name="notes" rows="3">${esc(sup.notes)}</textarea></div>

      <div class="stack-sm">
        <div class="micro-label">Mandatory Verification & Compliance Documents</div>
        ${docEntries.map(([key, label]) => `
          <label class="check-item">
            <span>${esc(label)}</span>
            <input type="checkbox" name="doc.${esc(key)}" ${sup.docs?.[key] ? 'checked' : ''} />
          </label>
        `).join('')}
      </div>

      <div class="row-between">
        <span class="muted" style="font-size:11.5px;">Evidence Ref: <strong class="mono">${esc(sup.evidenceId || 'None')}</strong></span>
        <button type="submit" class="btn btn-primary btn-sm">Save Supplier Record</button>
      </div>
    </form>
  `;
}

export function renderRfqBriefDrawer(state, rfqId) {
  const rfq = state.rfqs.find((r) => r.id === rfqId);
  const sku = state.skus.find((s) => s.id === rfq?.skuId);
  if (!rfq) return '';

  const text = `SUBJECT: RFQ ${rfq.id} - ${rfq.title} (Trial Order ${rfq.targetQty} pcs)

Hello,
We are requesting a formal quotation for a pilot order to India. Please reply with ALL fields below so we can evaluate fairly:

1. Exact unit price tiers (10 / 50 / 100 pcs) in USD or CNY, specifying EXW vs FOB Shenzhen/Ningbo.
2. Minimum Order Quantity (MOQ) and sample price + courier lead time.
3. Exact product HS code, net weight (g), gross packed weight (g), and OUTER CARTON dimensions (L×W×H cm) + pcs/carton.
4. Entity verification: Are you the actual factory or trading company? Please attach Business License (营业执照).
5. Material / compliance test reports (e.g., LFGB / food-contact / RoHS / no lithium battery confirmation).
6. Payment terms (prefer 30% deposit / 70% after pre-shipment QC inspection) & defective replacement SLA.
7. Confirmation of neutral packaging (ready for India Legal Metrology importer sticker).

Specific requirements:
${rfq.requirements}

---
您好！我们正在为印度市场首单试销询价（参考数量：${rfq.targetQty} 件），请按以下明细提供正式报价：
1. 10 / 50 / 100 件阶梯单价（USD 或 CNY），注明 EXW 还是 FOB 港口价。
2. 最低起订量 (MOQ)、样品费及交期。
3. 准确 HS 编码、单件净重/毛重(g)、外箱尺寸 (长×宽×高 cm) 及每箱装箱数。
4. 工厂资质：请注明源头工厂或贸易商，并附营业执照。
5. 材质及合规检测报告（如食品级检测 / RoHS / 是否含锂电池说明）。
6. 付款方式（倾向 30% 定金 / 70% 验货合格后尾款）及不良品售后条款。
7. 确认中性包装（需预留印度进口商及 MRP 标签位置）。

Ref SKU: ${sku?.id || ''} | Deadline: ${rfq.deadline}`;

  return `
    <div class="stack-md">
      <p class="muted" style="font-size:12.5px;margin:0;">Ready-to-send bilingual EN / 简体中文 brief designed to force exact carton dimensions, HS codes, and factory proof, eliminating hidden volumetric freight traps before you pay a cent.</p>
      <div class="pre-box" id="rfq-brief-text">${esc(text)}</div>
      <div class="row">
        <button class="btn btn-primary btn-sm" id="btn-copy-rfq">Copy Brief to Clipboard</button>
      </div>
    </div>
  `;
}

export function renderAccessControl(users = [], suppliers = [], currentProfile = null, loading = false) {
  const activeCount = users.filter((u) => u.status === 'active').length;
  const adminCount = users.filter((u) => u.role === 'buyer_admin' && u.status === 'active').length;
  const supplierCount = users.filter((u) => u.role === 'supplier' && u.status === 'active').length;
  const pendingCount = users.filter((u) => u.status === 'pending' || u.role === 'pending').length;

  const userRows = users.map((u) => {
    const isSelf = currentProfile && u.uid === currentProfile.uid;
    return `
      <tr data-user-row="${esc(u.uid)}">
        <td>
          <div style="font-weight:600;">${esc(u.displayName)} ${isSelf ? '<span class="badge accent">You</span>' : ''}</div>
          <div class="muted mono" style="font-size:11px;">${esc(u.email || u.uid)}</div>
        </td>
        <td>
          <select class="select-sm rbac-role-select" data-uid="${esc(u.uid)}" ${isSelf ? 'disabled' : ''}>
            ${ROLES.map((r) => `<option value="${esc(r)}" ${u.role === r ? 'selected' : ''}>${esc(ROLE_LABELS[r])}</option>`).join('')}
          </select>
        </td>
        <td>
          <select class="select-sm rbac-status-select" data-uid="${esc(u.uid)}" ${isSelf ? 'disabled' : ''}>
            ${['active', 'pending', 'revoked'].map((st) => `<option value="${esc(st)}" ${u.status === st ? 'selected' : ''}>${esc(st.charAt(0).toUpperCase() + st.slice(1))}</option>`).join('')}
          </select>
        </td>
        <td>
          <select class="select-sm rbac-supplier-select" data-uid="${esc(u.uid)}" ${u.role !== 'supplier' ? 'disabled' : ''}>
            <option value="">None</option>
            ${suppliers.map((s) => `<option value="${esc(s.id)}" ${u.supplierId === s.id ? 'selected' : ''}>${esc(s.id)} - ${esc(s.name)}</option>`).join('')}
          </select>
        </td>
        <td class="nowrap">
          ${isSelf
            ? '<span class="muted" style="font-size:11px;">Protected</span>'
            : `<button class="btn btn-primary btn-xs rbac-save-btn" data-action="save-user-role" data-uid="${esc(u.uid)}">Save</button>`}
        </td>
      </tr>
    `;
  }).join('');

  const matrixRows = ROLE_MATRIX.map((row) => {
    const cell = (val) => {
      const cls = val === 'Blocked' ? 'text-fail' : val.startsWith('Full') ? 'text-pass' : 'text-warn';
      return `<td class="${cls}" style="font-weight:500;">${esc(val)}</td>`;
    };
    return `
      <tr>
        <td style="font-weight:600;">${esc(row.capability)}</td>
        ${cell(row.buyer_admin)}
        ${cell(row.buyer_analyst)}
        ${cell(row.supplier)}
        ${cell(row.pending)}
      </tr>
    `;
  }).join('');

  return `
    <div class="stack-lg">
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="micro-label">Active Accounts</div>
          <div class="kpi-value">${activeCount}</div>
          <div class="kpi-foot"><span>Total directory</span><span class="mono">${users.length}</span></div>
        </div>
        <div class="kpi-card">
          <div class="micro-label">Buyer Admins</div>
          <div class="kpi-value text-pass">${adminCount}</div>
          <div class="kpi-foot">Full policy & approval rights</div>
        </div>
        <div class="kpi-card">
          <div class="micro-label">Active Suppliers</div>
          <div class="kpi-value">${supplierCount}</div>
          <div class="kpi-foot">Strictly isolated by supplierId</div>
        </div>
        <div class="kpi-card">
          <div class="micro-label">Pending Approval</div>
          <div class="kpi-value ${pendingCount > 0 ? 'text-warn' : ''}">${pendingCount}</div>
          <div class="kpi-foot">Zero data access until approved</div>
        </div>
      </div>

      <div class="panel-flush">
        <div class="panel-header">
          <div>
            <h2 class="section-title">User Directory & Role Assignment</h2>
            <p class="section-sub">New Google sign-ins default to Pending Approval with zero database access until activated here. Supplier accounts must be bound to a specific Supplier ID.</p>
          </div>
          <button class="btn btn-secondary btn-sm" data-action="refresh-users">${loading ? 'Refreshing...' : 'Refresh Directory'}</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>Bound Supplier ID</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${userRows || '<tr><td colspan="5" class="muted" style="text-align:center;padding:24px;">No users loaded yet.</td></tr>'}</tbody>
          </table>
        </div>
      </div>

      <div class="panel-flush">
        <div class="panel-header">
          <div>
            <h2 class="section-title">Server-Enforced RBAC Matrix</h2>
            <p class="section-sub">Enforced in Firestore security rules, independent of client interface controls.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table compact">
            <thead>
              <tr>
                <th>Capability</th>
                <th>Buyer Admin</th>
                <th>Buyer Analyst</th>
                <th>Supplier</th>
                <th>Pending</th>
              </tr>
            </thead>
            <tbody>${matrixRows}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function renderSchemaDrawer() {
  const schema = `// Live Firestore Schema (Enforced by firestore.rules)
// Zero client-side trust: Security Rules isolate suppliers strictly by /users/{uid}.supplierId

/users/{userId}                 // owner/admin R | self create 'pending' only | admin sets role/status/supplierId
  uid, displayName, role, status, supplierId, createdAt, updatedAt

/users/{userId}/private/profile // isolated PII: owner/admin R/W only
  email, photoUrl, updatedAt

/admins/{userId}                // read-only trusted admin marker docs
  enabled

/settings/global                // buyer R | buyer_admin W
  precision, fx{}, logistics{}, customs{}, domestic{}, gates{}, stressShocks{}, updatedAt

/suppliers/{supplierId}         // buyer RW | supplier R own doc & toggle docs checklist only
  id, name, country, city, channel, entityType, verificationStatus, incotermDefault, docs{}, scorecard{}, updatedAt

/skus/{skuId}                   // STRICTLY BUYER-ONLY (hidden from suppliers: sellingPrice, margin, CAC, RTO)
  id, title, hsnCode, bcdPct, igstPct, sellingPriceInr, packagingInr, deliveryInr, cacInr, rtoRatePct, updatedAt

/rfqs/{rfqId}                   // buyer RW | invited supplier R only (skuTitle denormalized, no prices)
  id, skuId, skuTitle, title, targetQty, targetIncoterms, deadline, requirements, invitedSupplierIds[], updatedAt

/quotes/{quoteId}               // buyer RW (award=admin) | supplier RW own non-awarded quotes only
  id, rfqId, skuId, supplierId, label, currency, incoterm, priceTiers[], moq, packedWeightGrams, L, W, H, updatedAt

/purchaseOrders/{poId}          // buyer RW (lock/approve=admin) | supplier R own POs only
  id, rfqId, skuId, skuTitle, supplierId, quoteId, qty, status, eta, incoterm, milestones[], updatedAt

/auditLogs/{eventId}            // Append-only server timestamp log (never updatable or deletable)
  id, actorUid, actor, actorRole, action, target, delta, ts, createdAt`;

  return `
    <div class="stack-md">
      <p class="muted" style="font-size:12.5px;margin:0;">These Firestore collections and security rules are active for M2Commerce SupplyOS. Always review and harden rules before opening access broadly.</p>
      <div class="pre-box">${esc(schema)}</div>
    </div>
  `;
}
