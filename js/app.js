/**
 * M2Commerce SupplyOS - Application Controller
 */

import {
  calculateUnitEconomics,
  evaluatePilotPortfolio,
  formatInr,
  formatMicro,
  fromMicro,
  mulMicro,
  toMicro,
} from './money.js';
import { CHANNELS, PO_STAGES } from './seed.js';
import {
  buildLandedCostCsv,
  clearState,
  downloadTextFile,
  esc,
  generateId,
  loadState,
  logAudit,
  saveState,
} from './store.js';
import {
  NAV_BUYER,
  NAV_SUPPLIER,
  renderCatalog,
  renderOverview,
  renderPos,
  renderRfqBriefDrawer,
  renderRfqs,
  renderSchemaDrawer,
  renderSettings,
  renderSkuDrawer,
  renderSupplierDrawer,
  renderSupplierPortal,
  renderSuppliers,
  statusBadge,
} from './views.js';
import { handleOperationsClick, renderOperations } from './operations.js';

let state = loadState();
let currentView = state.settings.viewRole === 'supplier' ? 'sup-home' : 'overview';
let filters = { supSearch: '', supChannel: 'ALL', supStatus: 'ALL' };
let activeDrawer = null;

const el = (id) => document.getElementById(id);

function toast(msg, type = '') {
  const root = el('toast-root');
  while (root.children.length >= 2) {
    root.firstElementChild.remove();
  }
  const div = document.createElement('div');
  div.className = `toast ${type}`;
  div.textContent = msg;
  root.appendChild(div);
  setTimeout(() => div.remove(), 3000);
}

function openDrawer({ kicker, title, html, meta = null }) {
  activeDrawer = meta;
  el('drawer-kicker').textContent = kicker;
  el('drawer-title').textContent = title;
  el('drawer-body').innerHTML = html;
  el('drawer-backdrop').classList.remove('hidden');
  el('drawer').classList.remove('hidden');
  el('drawer-close').focus();
}

function closeDrawer() {
  activeDrawer = null;
  el('drawer-backdrop').classList.add('hidden');
  el('drawer').classList.add('hidden');
}

function commit(action, target, delta = '') {
  logAudit(state, { action, target, delta });
  saveState(state);
  renderChrome();
}

function renderChrome() {
  const role = state.settings.viewRole;
  const navItems = role === 'supplier' ? NAV_SUPPLIER : NAV_BUYER;
  const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);

  // Role toggle pills
  el('role-buyer-btn').classList.toggle('active', role === 'buyer');
  el('role-supplier-btn').classList.toggle('active', role === 'supplier');
  el('supplier-picker-wrap').classList.toggle('hidden', role !== 'supplier');

  // Populate supplier picker
  const picker = el('preview-supplier-select');
  picker.innerHTML = state.suppliers
    .map((s) => `<option value="${esc(s.id)}" ${s.id === state.settings.previewSupplierId ? 'selected' : ''}>${esc(s.id)} · ${esc(s.name)}</option>`)
    .join('');

  // Role banner
  const banner = el('role-banner');
  if (role === 'supplier') {
    const sup = state.suppliers.find((s) => s.id === state.settings.previewSupplierId);
    banner.classList.remove('hidden');
    banner.innerHTML = `<span><strong>Supplier View Active (${esc(sup?.name || '')}):</strong> Strictly isolated: buyer selling prices, margins, CAC, RTO, rival bids & pilot cash cap are hidden.</span><button class="btn btn-secondary btn-xs" id="banner-return-buyer">Exit Supplier View</button>`;
  } else {
    banner.classList.add('hidden');
  }

  // Nav links
  const navEl = el('nav-links');
  navEl.innerHTML = navItems
    .map((item) => {
      let badge = '';
      if (item.id === 'suppliers') badge = `<span class="nav-count">${state.suppliers.length}</span>`;
      if (item.id === 'catalog') badge = `<span class="nav-count">${state.skus.length}</span>`;
      if (item.id === 'rfqs') badge = `<span class="nav-count">${state.rfqs.length}</span>`;
      if (item.id === 'pos') {
        badge = `<span class="nav-count ${portfolio.capBreached ? 'fail' : ''}">${portfolio.capBreached ? '!' : state.pos.filter((p) => p.status !== 'Cancelled').length}</span>`;
      }
      return `
        <button class="nav-item ${currentView === item.id ? 'active' : ''}" data-nav="${esc(item.id)}">
          <span class="nav-item-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${item.icon}</svg>
            <span>${esc(item.label)}</span>
          </span>
          ${badge}
        </button>
      `;
    })
    .join('');

  // Sidebar cap guard widget (buyer only)
  el('sidebar-cap-widget').classList.toggle('hidden', role === 'supplier');
  const dot = el('sidebar-cap-status');
  dot.className = `status-dot ${portfolio.capBreached ? 'fail' : portfolio.cashUtilizationPct > 85 ? 'warn' : 'pass'}`;
  el('sidebar-cap-units').textContent = `${portfolio.totalUnits} / ${portfolio.maxUnits}`;
  const ub = el('sidebar-cap-units-bar');
  ub.style.width = `${Math.min(100, portfolio.unitUtilizationPct)}%`;
  ub.className = `meter-fill ${portfolio.unitOverflow > 0 ? 'fail' : portfolio.unitUtilizationPct > 85 ? 'warn' : 'pass'}`;
  const cashShort = `₹${Math.round(fromMicro(portfolio.totalCashMicro)).toLocaleString('en-IN')}`;
  el('sidebar-cap-cash').textContent = `${cashShort} / ₹100k`;
  const cb = el('sidebar-cap-cash-bar');
  cb.style.width = `${Math.min(100, portfolio.cashUtilizationPct)}%`;
  cb.className = `meter-fill ${portfolio.cashOverflowMicro > 0n ? 'fail' : portfolio.cashUtilizationPct > 85 ? 'warn' : 'pass'}`;

  // FX ticker + precision buttons
  el('fx-usd-val').textContent = state.settings.fx.usdInr;
  el('fx-cny-val').textContent = state.settings.fx.cnyInr;
  document.querySelectorAll('.prec-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.prec) === Number(state.settings.precision));
  });
  el('fx-ticker').classList.toggle('hidden', role === 'supplier');
  el('btn-export-csv').classList.toggle('hidden', role === 'supplier');
}

function renderView() {
  renderChrome();
  const root = el('view-root');
  const titleEl = el('page-title');
  const subEl = el('page-subtitle');

  if (state.settings.viewRole === 'supplier') {
    const titles = {
      'sup-home': ['Supplier Workspace', 'Restricted external portal preview'],
      'sup-rfqs': ['Assigned RFQs', 'Submit accurate carton dimensions, weights & tier quotes'],
      'sup-pos': ['My Purchase Orders', 'Active orders assigned strictly to your factory'],
      'sup-docs': ['Compliance Documents', 'Upload readiness required before deposit release'],
    };
    const [t, s] = titles[currentView] || titles['sup-home'];
    titleEl.textContent = t;
    subEl.textContent = s;
    root.innerHTML = renderSupplierPortal(state, currentView);
    return;
  }

  switch (currentView) {
    case 'suppliers':
      titleEl.textContent = 'Suppliers Directory';
      subEl.textContent = 'Alibaba, IndiaMART, direct and global suppliers - identity, sourcing channel and compliance';
      root.innerHTML = renderSuppliers(state, filters);
      break;
    case 'operations':
      titleEl.textContent = 'Supply Operations';
      subEl.textContent = 'Suppliers, products, inventory and external system integrations';
      root.innerHTML = renderOperations(state, new URLSearchParams(location.search).get('ops') || 'overview');
      break;
    case 'catalog':
      titleEl.textContent = 'SKU Catalog & Cost Studio';
      subEl.textContent = 'Micro-precision landed cost, duty/IGST split, volumetric check & downside stress testing';
      root.innerHTML = renderCatalog(state);
      break;
    case 'rfqs':
      titleEl.textContent = 'RFQ & Quote Compare';
      subEl.textContent = 'Normalize USD/CNY, EXW/FOB/DDP & box volume into true landed ₹/unit';
      root.innerHTML = renderRfqs(state);
      break;
    case 'pos':
      titleEl.textContent = 'Purchase Orders';
      subEl.textContent = 'Hard enforcement of ≤ 100 aggregate units & ≤ ₹100,000.000 total cash outlay';
      root.innerHTML = renderPos(state);
      break;
    case 'settings':
      titleEl.textContent = 'Audit Ledger & Assumptions';
      subEl.textContent = 'Global FX, spread, customs valuation, stress shocks & immutable event history';
      root.innerHTML = renderSettings(state);
      break;
    case 'overview':
    default:
      currentView = 'overview';
      titleEl.textContent = 'Control Tower';
      subEl.textContent = 'Precision unit economics, pilot cap enforcement & leakage protection';
      root.innerHTML = renderOverview(state);
      break;
  }
}

function navigate(viewId) {
  currentView = viewId;
  el('sidebar').classList.remove('open');
  renderView();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function openQuoteFormDrawer({ quoteId = null, rfqId = null, skuId = null }) {
  const existing = quoteId ? state.quotes.find((q) => q.id === quoteId) : null;
  const isSupplier = state.settings.viewRole === 'supplier';
  const supOptions = state.suppliers
    .map((s) => `<option value="${esc(s.id)}" ${(existing?.supplierId || (isSupplier ? state.settings.previewSupplierId : '')) === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.channel)})</option>`)
    .join('');
  const skuOptions = state.skus
    .map((s) => `<option value="${esc(s.id)}" ${(existing?.skuId || skuId) === s.id ? 'selected' : ''}>${esc(s.id)} - ${esc(s.title)}</option>`)
    .join('');

  openDrawer({
    kicker: existing ? `Quote ${existing.id}` : 'New Supplier Quote',
    title: existing ? 'Update Quote Specs & Pricing' : 'Log Formal Supplier Quote',
    meta: { type: 'quote-form', quoteId },
    html: `
      <form id="quote-form" class="stack-md" data-quote-id="${esc(quoteId || '')}" data-rfq-id="${esc(rfqId || existing?.rfqId || '')}">
        <div class="field-grid-2">
          <div class="field"><label>SKU</label><select name="skuId" class="select" ${existing ? 'disabled' : ''}>${skuOptions}</select></div>
          <div class="field"><label>Supplier</label><select name="supplierId" class="select" ${isSupplier || existing ? 'disabled' : ''}>${supOptions}</select></div>
        </div>
        <div class="field"><label>Label / Shipping Route</label><input name="label" class="input" value="${esc(existing?.label || 'FOB Shenzhen Air Cargo')}" required /></div>
        <div class="field-grid">
          <div class="field"><label>Currency</label><select name="currency" class="select">${['USD', 'CNY', 'INR'].map((c) => `<option ${(existing?.currency || 'USD') === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div class="field"><label>Incoterm</label><select name="incoterm" class="select">${['FOB', 'EXW', 'CIF', 'DDP'].map((t) => `<option ${(existing?.incoterm || 'FOB') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
          <div class="field"><label>Unit Price (Exact)</label><input name="unitPrice" class="input mono" value="${esc(existing?.unitPrice ?? '')}" placeholder="e.g. 1.7250" required /></div>
          <div class="field"><label>MOQ</label><input name="moq" type="number" class="input mono" value="${esc(existing?.moq ?? 20)}" required /></div>
          <div class="field"><label>Gross Weight (g)</label><input name="packedWeightGrams" type="number" class="input mono" value="${esc(existing?.packedWeightGrams ?? 500)}" required /></div>
          <div class="field"><label>Lead Time (days)</label><input name="leadTimeDays" type="number" class="input mono" value="${esc(existing?.leadTimeDays ?? 15)}" /></div>
        </div>
        <div class="field-grid">
          <div class="field"><label>Carton L (cm)</label><input name="lengthCm" class="input mono" value="${esc(existing?.lengthCm ?? 12)}" required /></div>
          <div class="field"><label>Carton W (cm)</label><input name="widthCm" class="input mono" value="${esc(existing?.widthCm ?? 12)}" required /></div>
          <div class="field"><label>Carton H (cm)</label><input name="heightCm" class="input mono" value="${esc(existing?.heightCm ?? 15)}" required /></div>
        </div>
        ${!isSupplier ? `
          <div class="field-grid">
            <div class="field"><label>Freight (₹/kg)</label><input name="freightRatePerKgInr" class="input mono" value="${esc(existing?.freightRatePerKgInr ?? state.settings.logistics.airCargoRatePerKgInr)}" /></div>
            <div class="field"><label>EXW Pickup (₹)</label><input name="exwPickupInr" class="input mono" value="${esc(existing?.exwPickupInr ?? 0)}" /></div>
            <div class="field"><label>CHA Fee (₹)</label><input name="chaFeeInr" class="input mono" value="${esc(existing?.chaFeeInr ?? state.settings.logistics.defaultChaFeeInr)}" /></div>
          </div>
        ` : ''}
        <div class="row-between">
          <span class="muted" style="font-size:11.5px;">Carton L×W×H automatically checked for volumetric weight surcharge.</span>
          <button type="submit" class="btn btn-primary btn-sm">${existing ? 'Save Quote Revision' : 'Save Quote'}</button>
        </div>
      </form>
    `,
  });
}

function openPoDetailDrawer(poId) {
  const po = state.pos.find((p) => p.id === poId);
  if (!po) return;
  const sku = state.skus.find((s) => s.id === po.skuId);
  const quote = state.quotes.find((q) => q.id === po.quoteId);
  const sup = state.suppliers.find((s) => s.id === po.supplierId);
  const d = state.settings.precision;
  const econ = sku && quote ? calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: po.qty }) : null;
  const totalFob = econ?.fobInrUnit ? mulMicro(econ.fobInrUnit, toMicro(po.qty)) : 0n;
  const dep30 = mulMicro(totalFob, toMicro(0.3));
  const bal70 = totalFob - dep30;
  const customsOutlay = econ ? mulMicro((econ.bcdUnit ?? 0n) + (econ.swsUnit ?? 0n) + (econ.igstUnit ?? 0n) + (econ.chaFeeInrUnit ?? 0n), toMicro(po.qty)) : 0n;

  openDrawer({
    kicker: `Purchase Order · ${po.id}`,
    title: `${sku?.title || po.skuId} (${po.qty} units)`,
    html: `
      <div class="stack-md">
        <div class="row">${statusBadge(po.status)} <span class="badge">${esc(po.incoterm)}</span> <span class="badge">ETA ${esc(po.eta || '-')}</span></div>
        <div class="panel">
          <div class="section-title" style="margin-bottom:8px;">Cash Payment Schedule (Zero Surprise Outlays)</div>
          <div class="ledger-row"><span>1. Deposit to ${esc(sup?.name)} (30% FOB)</span><span class="mono">${formatInr(dep30, d)}</span></div>
          <div class="ledger-row"><span>2. Balance post-QC (70% FOB)</span><span class="mono">${formatInr(bal70, d)}</span></div>
          <div class="ledger-row"><span>3. Bank Wire + EXW + Inspection</span><span class="mono">${formatInr(econ ? mulMicro(econ.wireFeeInrUnit + econ.exwPickupInrUnit + econ.inspectionFeeInrUnit, toMicro(po.qty)) : 0n, d)}</span></div>
          <div class="ledger-row"><span>4. International Freight + Insurance</span><span class="mono">${formatInr(econ ? mulMicro(econ.baseFreightUnit + econ.insuranceUnit, toMicro(po.qty)) : 0n, d)}</span></div>
          <div class="ledger-row"><span>5. Customs (BCD + SWS + IGST + CHA)</span><span class="mono">${formatInr(customsOutlay, d)}</span></div>
          <div class="ledger-row total"><span>Total Upfront Cash (incl. Launch Opex)</span><span class="mono">${formatInr(econ?.pilotCashTotal, d)}</span></div>
        </div>
        <div class="panel">
          <div class="section-title" style="margin-bottom:6px;">Order Notes & Guardrails</div>
          <p class="muted" style="font-size:12.5px;margin:0;">${esc(po.notes || 'No notes.')}</p>
        </div>
      </div>
    `,
  });
}

// Event Delegation
document.addEventListener('click', (e) => {
  if (handleOperationsClick(e, state, renderView, (msg) => toast(msg, 'pass'))) return;
  const opsTab = e.target.closest('[data-ops-tab]');
  if (opsTab) {
    const url = new URL(location.href);
    url.searchParams.set('ops', opsTab.dataset.opsTab);
    history.replaceState({}, '', url);
    if (currentView !== 'operations') currentView = 'operations';
    renderView();
    return;
  }
  const navBtn = e.target.closest('[data-nav]');
  if (navBtn) {
    navigate(navBtn.dataset.nav);
    return;
  }

  const precBtn = e.target.closest('.prec-btn');
  if (precBtn) {
    state.settings.precision = Number(precBtn.dataset.prec);
    saveState(state);
    renderView();
    if (activeDrawer?.type === 'sku') {
      el('drawer-body').innerHTML = renderSkuDrawer(state, activeDrawer.skuId, activeDrawer.quoteId);
    }
    return;
  }

  const roleBtn = e.target.closest('[data-role]');
  if (roleBtn) {
    state.settings.viewRole = roleBtn.dataset.role;
    closeDrawer();
    currentView = state.settings.viewRole === 'supplier' ? 'sup-home' : 'overview';
    saveState(state);
    renderView();
    toast(state.settings.viewRole === 'supplier' ? 'Switched to isolated Supplier View preview' : 'Returned to Buyer Admin view');
    return;
  }

  if (e.target.id === 'banner-return-buyer') {
    state.settings.viewRole = 'buyer';
    currentView = 'overview';
    saveState(state);
    renderView();
    return;
  }

  if (e.target.closest('#fx-ticker')) {
    navigate('settings');
    return;
  }

  if (e.target.closest('#mobile-nav-open')) {
    el('sidebar').classList.add('open');
    return;
  }
  if (e.target.closest('#mobile-nav-close')) {
    el('sidebar').classList.remove('open');
    return;
  }
  if (e.target.closest('#drawer-close') || e.target.id === 'drawer-backdrop') {
    closeDrawer();
    return;
  }

  if (e.target.id === 'btn-export-csv') {
    downloadTextFile(`m2commerce-landed-cost-${new Date().toISOString().slice(0, 10)}.csv`, buildLandedCostCsv(state), 'text/csv;charset=utf-8');
    toast('Exported precision landed-cost CSV', 'pass');
    return;
  }

  if (e.target.id === 'btn-export-json') {
    downloadTextFile(`m2commerce-supplyos-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state, null, 2), 'application/json');
    toast('Downloaded JSON backup', 'pass');
    return;
  }

  if (e.target.id === 'btn-reset-demo') {
    state = clearState();
    closeDrawer();
    renderView();
    toast('Reset to M2Commerce baseline reference state');
    return;
  }

  if (e.target.id === 'btn-copy-rfq') {
    const txt = el('rfq-brief-text')?.textContent || '';
    navigator.clipboard?.writeText(txt).then(
      () => toast('Copied bilingual EN/中文 RFQ brief', 'pass'),
      () => toast('Select text manually to copy', 'fail')
    );
    return;
  }

  const act = e.target.closest('[data-action]');
  if (!act) return;
  const action = act.dataset.action;

  if (action === 'nav') navigate(act.dataset.id);
  else if (action === 'open-sku') {
    const sku = state.skus.find((s) => s.id === act.dataset.id);
    if (!sku) return;
    openDrawer({
      kicker: `Landed-Cost Studio · ${sku.id}`,
      title: sku.title,
      html: renderSkuDrawer(state, sku.id, sku.defaultQuoteId),
      meta: { type: 'sku', skuId: sku.id, quoteId: sku.defaultQuoteId },
    });
  } else if (action === 'open-supplier') {
    const sup = state.suppliers.find((s) => s.id === act.dataset.id);
    if (!sup) return;
    openDrawer({
      kicker: `Supplier Record · ${sup.id}`,
      title: sup.name,
      html: renderSupplierDrawer(state, sup.id),
      meta: { type: 'supplier', supId: sup.id },
    });
  } else if (action === 'open-rfq-brief') {
    openDrawer({
      kicker: `Bilingual RFQ Brief · ${act.dataset.id}`,
      title: 'English / 简体中文 Supplier Request',
      html: renderRfqBriefDrawer(state, act.dataset.id),
    });
  } else if (action === 'open-schema') {
    openDrawer({
      kicker: 'Backend Blueprint',
      title: 'Ready-to-Wire Firestore Schema',
      html: renderSchemaDrawer(),
    });
  } else if (action === 'open-po') {
    openPoDetailDrawer(act.dataset.id);
  } else if (action === 'new-quote') {
    openQuoteFormDrawer({ rfqId: act.dataset.rfq, skuId: act.dataset.sku });
  } else if (action === 'edit-quote') {
    openQuoteFormDrawer({ quoteId: act.dataset.id });
  } else if (action === 'award-quote') {
    const q = state.quotes.find((x) => x.id === act.dataset.id);
    if (!q) return;
    const sku = state.skus.find((s) => s.id === q.skuId);
    const qty = Number(act.dataset.qty || q.proposedQty || q.moq || 10);
    // Check MOQ
    if (q.moq && qty < q.moq) {
      toast(`Blocked: Target qty ${qty} is below supplier MOQ ${q.moq}`, 'fail');
      return;
    }
    state.quotes.forEach((x) => {
      if (x.rfqId === q.rfqId && x.status === 'Awarded') x.status = 'Comparing';
    });
    q.status = 'Awarded';
    if (sku) {
      sku.defaultQuoteId = q.id;
      sku.proposedQty = qty;
    }
    // Update existing PO or create draft PO
    const existingPo = state.pos.find((p) => p.skuId === q.skuId && p.status !== 'Cancelled');
    if (existingPo) {
      existingPo.quoteId = q.id;
      existingPo.supplierId = q.supplierId;
      existingPo.qty = qty;
    } else {
      state.pos.push({
        id: generateId('PO-2026', state.pos),
        rfqId: q.rfqId,
        skuId: q.skuId,
        supplierId: q.supplierId,
        quoteId: q.id,
        qty,
        status: 'Draft',
        eta: '2027-02-15',
        incoterm: q.incoterm,
        milestones: [],
        notes: `Draft created from awarded quote ${q.id}.`,
      });
    }
    commit(`Awarded quote ${q.id}`, q.skuId, `${qty} units · ${q.incoterm}`);
    renderView();
    toast(`Awarded ${q.id} & synced Draft PO`, 'pass');
  } else if (action === 'new-supplier') {
    openDrawer({
      kicker: 'Onboarding',
      title: 'Add China-First Supplier',
      html: `
        <form id="new-supplier-form" class="stack-md">
          <div class="field-grid-2">
            <div class="field"><label>Company Name</label><input name="name" class="input" required placeholder="e.g. Ningbo Haoyi Silicone Co." /></div>
            <div class="field"><label>City / Cluster</label><input name="city" class="input" required placeholder="e.g. Ningbo" /></div>
            <div class="field"><label>Channel</label><select name="channel" class="select">${CHANNELS.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
            <div class="field"><label>Entity Type</label><select name="entityType" class="select"><option>Marketplace Card</option><option>Trading Company</option><option>Manufacturer (Self-Declared)</option><option>Verified Factory</option></select></div>
          </div>
          <div class="field"><label>Listing / Evidence URL</label><input name="listingUrl" class="input" placeholder="https://..." /></div>
          <div class="field"><label>Categories (comma-separated)</label><input name="categories" class="input" placeholder="Kitchen, Silicone" /></div>
          <button type="submit" class="btn btn-primary btn-sm">Create Supplier Record</button>
        </form>
      `,
    });
  } else if (action === 'new-sku') {
    openDrawer({
      kicker: 'Catalog',
      title: 'Add Candidate SKU',
      html: `
        <form id="new-sku-form" class="stack-md">
          <div class="field"><label>SKU Title</label><input name="title" class="input" required placeholder="e.g. Magnetic Under-Cabinet Cable Organizer" /></div>
          <div class="field-grid-2">
            <div class="field"><label>Category</label><input name="category" class="input" value="Desk & Office" /></div>
            <div class="field"><label>HSN Code</label><input name="hsnCode" class="input mono" placeholder="3926.90.99" /></div>
            <div class="field"><label>Target Selling Price (₹)</label><input name="sellingPriceInr" class="input mono" placeholder="799.000" /></div>
            <div class="field"><label>Initial Qty</label><input name="proposedQty" type="number" class="input mono" value="25" /></div>
          </div>
          <div class="muted" style="font-size:11.5px;">Packaging, delivery, CAC, weight & carton dimensions stay visibly null until verified, preventing fake profitability.</div>
          <button type="submit" class="btn btn-primary btn-sm">Create SKU</button>
        </form>
      `,
    });
  } else if (action === 'new-rfq') {
    openDrawer({
      kicker: 'Sourcing',
      title: 'Create New RFQ',
      html: `
        <form id="new-rfq-form" class="stack-md">
          <div class="field"><label>SKU</label><select name="skuId" class="select">${state.skus.map((s) => `<option value="${esc(s.id)}">${esc(s.id)} - ${esc(s.title)}</option>`).join('')}</select></div>
          <div class="field"><label>RFQ Title</label><input name="title" class="input" required placeholder="Pilot trial quote request" /></div>
          <div class="field-grid">
            <div class="field"><label>Target Qty</label><input name="targetQty" type="number" class="input mono" value="30" required /></div>
            <div class="field"><label>Target Incoterm</label><input name="targetIncoterms" class="input" value="FOB Shenzhen" /></div>
            <div class="field"><label>Deadline</label><input name="deadline" type="date" class="input" value="2027-01-10" /></div>
          </div>
          <div class="field"><label>Technical & Packaging Requirements</label><textarea name="requirements" rows="3" placeholder="HS code, outer carton L×W×H, neutral kraft box, 30/70 payment split..."></textarea></div>
          <button type="submit" class="btn btn-primary btn-sm">Publish RFQ Draft</button>
        </form>
      `,
    });
  } else if (action === 'new-po') {
    openDrawer({
      kicker: 'Procurement',
      title: 'Draft Purchase Order',
      html: `
        <form id="new-po-form" class="stack-md">
          <div class="field"><label>Approved Quote</label><select name="quoteId" class="select">${state.quotes.filter((q) => q.unitPrice !== null).map((q) => `<option value="${esc(q.id)}">${esc(q.id)} - ${esc(q.skuId)} (${esc(q.currency)} ${esc(q.unitPrice)}, MOQ ${q.moq})</option>`).join('')}</select></div>
          <div class="field-grid-2">
            <div class="field"><label>Quantity</label><input name="qty" type="number" class="input mono" value="10" min="1" max="500" required /></div>
            <div class="field"><label>Target ETA</label><input name="eta" type="date" class="input" value="2027-02-20" /></div>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Add Draft PO</button>
        </form>
      `,
    });
  }
});

// Input & Change Listeners
document.addEventListener('input', (e) => {
  if (e.target.id === 'sup-search') {
    filters.supSearch = e.target.value;
    const caret = e.target.selectionStart;
    renderView();
    const inp = el('sup-search');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(caret, caret);
    }
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'preview-supplier-select') {
    state.settings.previewSupplierId = e.target.value;
    saveState(state);
    renderView();
    return;
  }
  if (e.target.id === 'sup-channel') {
    filters.supChannel = e.target.value;
    renderView();
    return;
  }
  if (e.target.id === 'sup-status') {
    filters.supStatus = e.target.value;
    renderView();
    return;
  }
  if (e.target.id === 'drawer-quote-switch') {
    const skuId = e.target.dataset.skuId;
    activeDrawer = { type: 'sku', skuId, quoteId: e.target.value };
    el('drawer-body').innerHTML = renderSkuDrawer(state, skuId, e.target.value);
    return;
  }
  if (e.target.classList.contains('sup-doc-toggle')) {
    const sup = state.suppliers.find((s) => s.id === e.target.dataset.supId);
    if (sup) {
      sup.docs = sup.docs || {};
      sup.docs[e.target.dataset.docKey] = e.target.checked;
      commit(`Updated compliance doc ${e.target.dataset.docKey}`, sup.id, e.target.checked ? 'Checked' : 'Unchecked');
      renderView();
      toast('Compliance checklist updated', 'pass');
    }
    return;
  }
  if (e.target.classList.contains('po-qty-input')) {
    const po = state.pos.find((p) => p.id === e.target.dataset.poId);
    if (po) {
      const nextQty = Math.max(1, Number(e.target.value) || 1);
      po.qty = nextQty;
      const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);
      commit(`Updated PO qty`, po.id, `${nextQty} units (total ${portfolio.totalUnits}/${portfolio.maxUnits})`);
      renderView();
      if (portfolio.capBreached) toast('Pilot cap breached! Reduce qty before approval.', 'fail');
    }
    return;
  }
  if (e.target.classList.contains('po-status-select')) {
    const po = state.pos.find((p) => p.id === e.target.dataset.poId);
    if (po) {
      const nextStatus = e.target.value;
      const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);
      if (['Quote Locked', 'Deposit Paid (30%)', 'In Production'].includes(nextStatus) && portfolio.capBreached) {
        toast('Cannot approve PO while aggregate pilot cap is breached!', 'fail');
        renderView();
        return;
      }
      po.status = nextStatus;
      commit(`PO status → ${nextStatus}`, po.id, '');
      renderView();
      toast(`${po.id} moved to ${nextStatus}`, 'pass');
    }
    return;
  }
  if (e.target.id === 'input-import-json') {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      try {
        const parsed = JSON.parse(txt);
        if (!parsed.settings || !Array.isArray(parsed.skus)) throw new Error('Invalid schema');
        state = parsed;
        saveState(state);
        renderView();
        toast('Imported backup JSON successfully', 'pass');
      } catch {
        toast('Invalid backup JSON file', 'fail');
      }
    });
  }
});

// Form Submissions
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);

  if (e.target.id === 'sku-econ-form') {
    const sku = state.skus.find((s) => s.id === e.target.dataset.skuId);
    const quote = state.quotes.find((q) => q.id === e.target.dataset.quoteId);
    if (!sku) return;
    const nullable = (v) => (String(v ?? '').trim() === '' ? null : String(v).trim());
    const numOrNull = (v) => (String(v ?? '').trim() === '' ? null : Number(v));

    sku.proposedQty = Math.max(1, Number(fd.get('proposedQty')) || 1);
    sku.sellingPriceInr = nullable(fd.get('sellingPriceInr'));
    sku.bcdPct = nullable(fd.get('bcdPct'));
    sku.igstPct = nullable(fd.get('igstPct'));
    sku.outputGstPct = nullable(fd.get('igstPct'));
    sku.packagingInr = nullable(fd.get('packagingInr'));
    sku.deliveryInr = nullable(fd.get('deliveryInr'));
    sku.cacInr = nullable(fd.get('cacInr'));
    sku.marketplaceFeePct = nullable(fd.get('marketplaceFeePct'));
    sku.rtoRatePct = nullable(fd.get('rtoRatePct'));
    sku.defectRatePct = nullable(fd.get('defectRatePct'));
    sku.packedWeightGrams = numOrNull(fd.get('packedWeightGrams'));
    sku.lengthCm = numOrNull(fd.get('lengthCm'));
    sku.widthCm = numOrNull(fd.get('widthCm'));
    sku.heightCm = numOrNull(fd.get('heightCm'));

    if (quote) {
      quote.unitPrice = nullable(fd.get('unitPrice'));
      quote.moq = numOrNull(fd.get('moq'));
      quote.packedWeightGrams = numOrNull(fd.get('packedWeightGrams'));
      quote.lengthCm = numOrNull(fd.get('lengthCm'));
      quote.widthCm = numOrNull(fd.get('widthCm'));
      quote.heightCm = numOrNull(fd.get('heightCm'));
      quote.freightRatePerKgInr = nullable(fd.get('freightRatePerKgInr'));
      if (quote.priceTiers && quote.priceTiers.length === 0 && quote.unitPrice) {
        quote.priceTiers = [{ minQty: quote.moq || 1, unitPrice: quote.unitPrice }];
      } else if (quote.priceTiers?.length > 0 && quote.unitPrice) {
        // Override active tier calculation cleanly by syncing top matching tier or clearing stale tiers
        const matched = quote.priceTiers.find((t) => sku.proposedQty >= t.minQty);
        if (matched) matched.unitPrice = quote.unitPrice;
      }
    }

    const econ = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: sku.proposedQty });
    commit('Updated SKU economics', sku.id, `Contrib ${formatInr(econ.contributionUnit, state.settings.precision)}/u`);
    el('drawer-body').innerHTML = renderSkuDrawer(state, sku.id, quote?.id);
    renderView();
    toast('Recalculated to 10⁻⁶ precision', 'pass');
    return;
  }

  if (e.target.id === 'supplier-edit-form') {
    const sup = state.suppliers.find((s) => s.id === e.target.dataset.supId);
    if (!sup) return;
    sup.name = String(fd.get('name')).trim();
    sup.city = String(fd.get('city')).trim();
    sup.entityType = String(fd.get('entityType'));
    sup.verificationStatus = String(fd.get('verificationStatus'));
    sup.incotermDefault = String(fd.get('incotermDefault'));
    sup.leadTimeDays = Number(fd.get('leadTimeDays')) || 0;
    sup.paymentTerms = String(fd.get('paymentTerms')).trim();
    sup.notes = String(fd.get('notes')).trim();
    sup.docs = {
      businessLicense: fd.has('doc.businessLicense'),
      exportLicense: fd.has('doc.exportLicense'),
      materialCert: fd.has('doc.materialCert'),
      ipClearance: fd.has('doc.ipClearance'),
      labelingSpec: fd.has('doc.labelingSpec'),
      bisQcoChecked: fd.has('doc.bisQcoChecked'),
    };
    commit('Updated supplier verification', sup.id, `${sup.entityType} · ${sup.verificationStatus}`);
    closeDrawer();
    renderView();
    toast('Supplier record saved', 'pass');
    return;
  }

  if (e.target.id === 'new-supplier-form') {
    const newId = generateId('SUP-CN', state.suppliers);
    state.suppliers.push({
      id: newId,
      name: String(fd.get('name')).trim(),
      country: 'CN',
      city: String(fd.get('city')).trim(),
      province: 'China',
      channel: String(fd.get('channel')),
      entityType: String(fd.get('entityType')),
      verificationStatus: 'Unverified',
      incotermDefault: 'FOB',
      paymentTerms: '30/70 (confirm)',
      leadTimeDays: 15,
      sampleLeadDays: 7,
      defectPolicy: 'Unconfirmed',
      tradeAssurance: false,
      evidenceId: 'MANUAL-ENTRY',
      listingUrl: String(fd.get('listingUrl') || '').trim(),
      categories: String(fd.get('categories') || 'General').split(',').map((s) => s.trim()).filter(Boolean),
      scorecard: { reliability: 50, pricing: 50, moqFlex: 50, communication: 50, compliance: 30 },
      docs: { businessLicense: false, exportLicense: false, materialCert: false, ipClearance: false, labelingSpec: false, bisQcoChecked: false },
      notes: 'Added via prototype onboarding form.',
    });
    commit('Added CN supplier', newId, String(fd.get('name')));
    closeDrawer();
    renderView();
    toast(`Created ${newId}`, 'pass');
    return;
  }

  if (e.target.id === 'new-sku-form') {
    const newId = generateId('IR', state.skus);
    state.skus.push({
      id: newId,
      title: String(fd.get('title')).trim(),
      category: String(fd.get('category')).trim(),
      image: '',
      hsnCode: String(fd.get('hsnCode') || '').trim(),
      bcdPct: '10.000',
      igstPct: '18.000',
      outputGstPct: '18.000',
      indianBenchmarkInr: null,
      benchmarkNote: 'Add live India benchmark',
      sellingPriceInr: String(fd.get('sellingPriceInr') || '').trim() || null,
      packagingInr: null,
      deliveryInr: null,
      marketplaceFeePct: '14.500',
      marketplaceFixedInr: '25.000',
      paymentGatewayPct: '2.000',
      cacInr: null,
      rtoRatePct: '12.000',
      defectRatePct: '2.000',
      reverseShipInr: '65.000',
      packedWeightGrams: null,
      lengthCm: null,
      widthCm: null,
      heightCm: null,
      complianceStatus: 'Pending Audit',
      complianceNotes: 'Pending supplier docs & BIS/QCO check.',
      evidenceTier: 'Manual Entry (Incomplete)',
      defaultQuoteId: null,
      proposedQty: Number(fd.get('proposedQty')) || 20,
    });
    commit('Added candidate SKU', newId, String(fd.get('title')));
    closeDrawer();
    renderView();
    toast(`Created ${newId} (missing fields kept null)`, 'pass');
    return;
  }

  if (e.target.id === 'new-rfq-form') {
    const newId = generateId('RFQ-2026', state.rfqs);
    state.rfqs.unshift({
      id: newId,
      skuId: String(fd.get('skuId')),
      title: String(fd.get('title')).trim(),
      targetQty: Number(fd.get('targetQty')) || 20,
      targetIncoterms: String(fd.get('targetIncoterms')).trim(),
      deadline: String(fd.get('deadline')),
      status: 'Open Draft',
      requirements: String(fd.get('requirements')).trim(),
    });
    commit('Created RFQ', newId, `${fd.get('targetQty')} units`);
    closeDrawer();
    renderView();
    toast(`Created ${newId}`, 'pass');
    return;
  }

  if (e.target.id === 'quote-form') {
    const qId = e.target.dataset.quoteId;
    const isSupplier = state.settings.viewRole === 'supplier';
    if (qId) {
      const q = state.quotes.find((x) => x.id === qId);
      if (q) {
        q.label = String(fd.get('label')).trim();
        q.currency = String(fd.get('currency'));
        q.incoterm = String(fd.get('incoterm'));
        q.unitPrice = String(fd.get('unitPrice')).trim();
        q.priceTiers = [{ minQty: Number(fd.get('moq')) || 1, unitPrice: q.unitPrice }];
        q.moq = Number(fd.get('moq')) || 1;
        q.packedWeightGrams = Number(fd.get('packedWeightGrams')) || 0;
        q.lengthCm = Number(fd.get('lengthCm')) || 0;
        q.widthCm = Number(fd.get('widthCm')) || 0;
        q.heightCm = Number(fd.get('heightCm')) || 0;
        q.leadTimeDays = Number(fd.get('leadTimeDays')) || 0;
        if (!isSupplier) {
          q.freightRatePerKgInr = String(fd.get('freightRatePerKgInr')).trim();
          q.exwPickupInr = String(fd.get('exwPickupInr')).trim();
          q.chaFeeInr = String(fd.get('chaFeeInr')).trim();
        }
        commit('Revised quote', q.id, `${q.currency} ${q.unitPrice} · ${q.incoterm}`);
      }
    } else {
      const newId = generateId('QT', state.quotes);
      const skuId = String(fd.get('skuId'));
      const supId = isSupplier ? state.settings.previewSupplierId : String(fd.get('supplierId'));
      const uPrice = String(fd.get('unitPrice')).trim();
      state.quotes.push({
        id: newId,
        rfqId: e.target.dataset.rfqId || '',
        skuId,
        supplierId: supId,
        label: String(fd.get('label')).trim(),
        currency: String(fd.get('currency')),
        incoterm: String(fd.get('incoterm')),
        unitPrice: uPrice,
        priceTiers: [{ minQty: Number(fd.get('moq')) || 1, unitPrice: uPrice }],
        unitAddonForeign: '0',
        moq: Number(fd.get('moq')) || 1,
        proposedQty: 30,
        packedWeightGrams: Number(fd.get('packedWeightGrams')) || 500,
        lengthCm: Number(fd.get('lengthCm')) || 12,
        widthCm: Number(fd.get('widthCm')) || 12,
        heightCm: Number(fd.get('heightCm')) || 15,
        freightRatePerKgInr: isSupplier ? state.settings.logistics.airCargoRatePerKgInr : String(fd.get('freightRatePerKgInr')).trim(),
        freightUnitInrOverride: null,
        inspectionFeeInr: '1200.000',
        wireFeeInr: state.settings.fx.wireFeeInr,
        exwPickupInr: isSupplier ? '0' : String(fd.get('exwPickupInr')).trim(),
        chaFeeInr: isSupplier ? state.settings.logistics.defaultChaFeeInr : String(fd.get('chaFeeInr')).trim(),
        leadTimeDays: Number(fd.get('leadTimeDays')) || 15,
        status: 'Comparing',
        sourceTag: isSupplier ? 'Supplier Portal Submission' : 'Buyer Entry',
      });
      commit('Logged new quote', newId, `${fd.get('currency')} ${uPrice}`);
    }
    closeDrawer();
    renderView();
    toast('Quote saved & normalized', 'pass');
    return;
  }

  if (e.target.id === 'new-po-form') {
    const quote = state.quotes.find((q) => q.id === String(fd.get('quoteId')));
    if (!quote) return;
    const qty = Math.max(1, Number(fd.get('qty')) || 1);
    const newPo = {
      id: generateId('PO-2026', state.pos),
      rfqId: quote.rfqId,
      skuId: quote.skuId,
      supplierId: quote.supplierId,
      quoteId: quote.id,
      qty,
      status: 'Draft',
      eta: String(fd.get('eta')),
      incoterm: quote.incoterm,
      milestones: [],
      notes: 'Draft PO: verify compliance docs & cap guard before deposit.',
    };
    state.pos.push(newPo);
    const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);
    commit('Drafted PO', newPo.id, `${qty} units`);
    closeDrawer();
    renderView();
    toast(portfolio.capBreached ? 'Draft added. WARNING: pilot cap breached!' : `Created ${newPo.id}`, portfolio.capBreached ? 'fail' : 'pass');
    return;
  }

  if (e.target.id === 'settings-form') {
    state.settings.fx.usdInr = String(fd.get('fx.usdInr')).trim();
    state.settings.fx.cnyInr = String(fd.get('fx.cnyInr')).trim();
    state.settings.fx.bankSpreadPct = String(fd.get('fx.bankSpreadPct')).trim();
    state.settings.fx.wireFeeInr = String(fd.get('fx.wireFeeInr')).trim();
    state.settings.logistics.volumetricDivisor = Number(fd.get('logistics.volumetricDivisor')) || 5000;
    state.settings.logistics.defaultExwPickupInr = String(fd.get('logistics.defaultExwPickupInr')).trim();
    state.settings.logistics.defaultChaFeeInr = String(fd.get('logistics.defaultChaFeeInr')).trim();
    state.settings.customs.defaultInsurancePct = String(fd.get('customs.defaultInsurancePct')).trim();
    state.settings.customs.swsPctOfBcd = String(fd.get('customs.swsPctOfBcd')).trim();
    state.settings.customs.itcEligible = fd.has('customs.itcEligible');
    state.settings.stressShocks = {
      fxPct: Number(fd.get('stressShocks.fxPct')) || 0,
      freightPct: Number(fd.get('stressShocks.freightPct')) || 0,
      sellingPricePct: Number(fd.get('stressShocks.sellingPricePct')) || 0,
      cacPct: Number(fd.get('stressShocks.cacPct')) || 0,
      rtoPp: Number(fd.get('stressShocks.rtoPp')) || 0,
    };
    commit('Updated global FX/cost assumptions', 'Settings', `USD ${state.settings.fx.usdInr} · Spread ${state.settings.fx.bankSpreadPct}%`);
    renderView();
    toast('Global assumptions applied: all SKUs recalculated', 'pass');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !el('drawer').classList.contains('hidden')) {
    closeDrawer();
  }
});

// Boot
renderView();
