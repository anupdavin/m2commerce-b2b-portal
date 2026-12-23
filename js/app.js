/**
 * M2Commerce SupplyOS - Application Controller (Firebase Auth + RBAC + Firestore)
 */

import {
  calculateUnitEconomics,
  evaluatePilotPortfolio,
  formatInr,
  fromMicro,
  mulMicro,
  toMicro,
} from './money.js';
import { CHANNELS, PO_STAGES } from './seed.js';
import {
  buildLandedCostCsv,
  downloadTextFile,
  esc,
  generateId,
} from './store.js';
import {
  ROLE_LABELS,
  canAwardQuote,
  canEditSettings,
  canManageUsers,
  canPromotePo,
  ensureUserProfile,
  isActiveAdmin,
  isBuyerRole,
  isSupplierRole,
  listAllUsers,
  signInWithGoogle,
  signOutUser,
  subscribeUserProfile,
  updateUserRole,
  watchAuthState,
} from './auth.js';
import { initFirebase } from './firebase.js';
import {
  appendAuditLogDoc,
  fallbackInitialState,
  loadWorkspaceState,
  savePoDoc,
  saveQuoteDoc,
  saveRfqDoc,
  saveSettingsDoc,
  saveSkuDoc,
  saveSupplierDoc,
  seedBaselineData,
  updateSupplierDocsChecklist,
} from './firestore-repo.js';
import {
  NAV_BUYER,
  NAV_SUPPLIER,
  renderAccessControl,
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

let authProfile = null;
let profileUnsub = null;
let fbUserCurrent = null;
let state = fallbackInitialState();
let adminUsers = [];
let usersLoading = false;
let currentView = 'overview';
let opsTab = 'overview';
let adminPreviewRole = 'buyer';
let filters = { supSearch: '', supChannel: 'ALL', supStatus: 'ALL' };
let activeDrawer = null;

const el = (id) => document.getElementById(id);

function showAuthScreen(mode, errMsg = '') {
  el('auth-gate').classList.remove('hidden');
  el('app-shell').classList.add('hidden');
  el('auth-loading').classList.toggle('hidden', mode !== 'loading');
  el('auth-signin').classList.toggle('hidden', mode !== 'signin');
  el('auth-pending').classList.toggle('hidden', mode !== 'pending');

  const errEl = el('auth-error');
  if (errMsg) {
    errEl.textContent = errMsg;
    errEl.classList.remove('hidden');
  } else {
    errEl.classList.add('hidden');
    errEl.textContent = '';
  }

  if (mode === 'pending' && authProfile) {
    const isRevoked = authProfile.status === 'revoked';
    el('auth-pending-title').textContent = isRevoked ? 'Account Access Revoked' : 'Access Pending Approval';
    const badge = el('auth-pending-badge');
    badge.className = `badge ${isRevoked ? 'fail' : 'warn'}`;
    badge.textContent = isRevoked ? 'Revoked' : 'Pending';
    el('auth-pending-desc').textContent = isRevoked
      ? 'Your access to M2Commerce SupplyOS has been revoked by a Buyer Admin. Contact your administrator if this is unexpected.'
      : 'Your Google account is signed in, but a Buyer Admin must assign your role before you can view workspace records.';
    el('auth-pending-name').textContent = authProfile.displayName || 'User';
    el('auth-pending-email').textContent = authProfile.email || authProfile.uid;
  }
}

function showAppShell() {
  el('auth-gate').classList.add('hidden');
  el('app-shell').classList.remove('hidden');
}

function toast(msg, type = '') {
  const root = el('toast-root');
  if (!root) return;
  while (root.children.length >= 2) {
    root.firstElementChild.remove();
  }
  const div = document.createElement('div');
  div.className = `toast ${type}`;
  div.textContent = msg;
  root.appendChild(div);
  setTimeout(() => div.remove(), 3500);
}

function formatErrorToast(err, fallback = 'Operation failed') {
  const raw = err instanceof Error ? err.message : String(err || fallback);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error) return parsed.error;
  } catch {
    // Plain error message
  }
  return raw || fallback;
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

function effectiveViewRole() {
  if (isSupplierRole(authProfile)) return 'supplier';
  if (isActiveAdmin(authProfile)) return adminPreviewRole;
  return 'buyer';
}

function syncStateMeta() {
  state.authProfile = authProfile;
  state.settings.viewRole = effectiveViewRole();
  if (isSupplierRole(authProfile)) {
    state.settings.previewSupplierId = authProfile.supplierId;
  }
}

async function logAndRenderAudit(action, target, delta = '') {
  if (!authProfile) return;
  const entry = await appendAuditLogDoc(authProfile, { action, target, delta });
  if (entry && isBuyerRole(authProfile)) {
    state.auditLog.unshift({
      ...entry,
      createdAt: new Date(),
    });
    if (state.auditLog.length > 100) state.auditLog.length = 100;
  }
}

async function refreshUsersDirectory() {
  if (!canManageUsers(authProfile)) return;
  usersLoading = true;
  if (currentView === 'access') renderView();
  try {
    adminUsers = await listAllUsers();
  } catch (err) {
    toast(formatErrorToast(err, 'Failed to load user directory'), 'fail');
  } finally {
    usersLoading = false;
    if (currentView === 'access') renderView();
  }
}

function renderAccountFooter() {
  if (!authProfile) return;
  const avatarEl = el('account-avatar');
  if (authProfile.photoUrl) {
    avatarEl.innerHTML = `<img src="${esc(authProfile.photoUrl)}" alt="" referrerpolicy="no-referrer" />`;
  } else {
    const initials = (authProfile.displayName || 'U')
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    avatarEl.textContent = initials || 'U';
  }
  el('account-name').textContent = authProfile.displayName || 'User';
  el('account-email').textContent = authProfile.email || '';
  const roleBadge = el('account-role-badge');
  roleBadge.textContent = ROLE_LABELS[authProfile.role] || authProfile.role;
  roleBadge.className = `badge ${
    authProfile.role === 'buyer_admin'
      ? 'pass'
      : authProfile.role === 'buyer_analyst'
      ? 'accent'
      : authProfile.role === 'supplier'
      ? 'warn'
      : ''
  }`;
}

function renderChrome() {
  syncStateMeta();
  const role = state.settings.viewRole;
  const isAdmin = isActiveAdmin(authProfile);
  const navItems = role === 'supplier'
    ? NAV_SUPPLIER
    : NAV_BUYER.filter((item) => !item.adminOnly || canManageUsers(authProfile));
  const portfolio = role === 'buyer'
    ? evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings)
    : { capBreached: false, totalUnits: 0, maxUnits: 100, unitUtilizationPct: 0, unitOverflow: 0, totalCashMicro: 0n, cashUtilizationPct: 0, cashOverflowMicro: 0n };

  // Role toggle pills strictly for Buyer Admin preview only
  el('role-switch-wrap').classList.toggle('hidden', !isAdmin);
  el('role-buyer-btn').classList.toggle('active', role === 'buyer');
  el('role-supplier-btn').classList.toggle('active', role === 'supplier');
  el('supplier-picker-wrap').classList.toggle('hidden', !(isAdmin && role === 'supplier'));

  if (isAdmin && role === 'supplier') {
    const picker = el('preview-supplier-select');
    picker.innerHTML = state.suppliers
      .map((s) => `<option value="${esc(s.id)}" ${s.id === state.settings.previewSupplierId ? 'selected' : ''}>${esc(s.id)} · ${esc(s.name)}</option>`)
      .join('');
  }

  // Banner
  const banner = el('role-banner');
  if (role === 'supplier') {
    const sup = state.suppliers.find((s) => s.id === state.settings.previewSupplierId);
    banner.classList.remove('hidden');
    if (isAdmin) {
      banner.innerHTML = `<span><strong>Admin Preview as Supplier (${esc(sup?.name || '')}):</strong> Real supplier accounts are strictly isolated by Firestore rules.</span><button class="btn btn-secondary btn-xs" id="banner-return-buyer">Exit Preview</button>`;
    } else {
      banner.innerHTML = `<span><strong>Isolated Supplier Account (${esc(sup?.name || authProfile.supplierId)}):</strong> You can only access your assigned RFQs, quotes, compliance docs, and purchase orders.</span>`;
    }
  } else if (authProfile?.role === 'buyer_analyst') {
    banner.classList.remove('hidden');
    banner.innerHTML = `<span><strong>Buyer Analyst Mode:</strong> You can edit suppliers, SKUs, RFQs, non-awarded quotes, and draft POs. Global FX settings, quote awards, PO approvals, and roles require Buyer Admin.</span>`;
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
      if (item.id === 'access' && adminUsers.length > 0) {
        const pending = adminUsers.filter((u) => u.status === 'pending' || u.role === 'pending').length;
        badge = pending > 0 ? `<span class="nav-count fail">${pending}</span>` : `<span class="nav-count">${adminUsers.length}</span>`;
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
  renderAccountFooter();
}

function renderView() {
  if (!authProfile || authProfile.status !== 'active') return;
  renderChrome();
  const root = el('view-root');
  const titleEl = el('page-title');
  const subEl = el('page-subtitle');

  if (state.settings.viewRole === 'supplier') {
    const titles = {
      'sup-home': ['Supplier Workspace', 'Restricted external supplier portal'],
      'sup-rfqs': ['Assigned RFQs', 'Submit accurate carton dimensions, weights & tier quotes'],
      'sup-pos': ['My Purchase Orders', 'Active orders assigned strictly to your factory'],
      'sup-docs': ['Compliance Documents', 'Checklist readiness required before deposit release'],
    };
    const [t, s] = titles[currentView] || titles['sup-home'];
    titleEl.textContent = t;
    subEl.textContent = s;
    root.innerHTML = renderSupplierPortal(state, currentView);
    return;
  }

  switch (currentView) {
    case 'operations':
      titleEl.textContent = 'Supply Operations';
      subEl.textContent = 'Suppliers, products, inventory & REST API integration foundation';
      root.innerHTML = renderOperations(state, opsTab);
      break;
    case 'suppliers':
      titleEl.textContent = 'Suppliers Directory';
      subEl.textContent = 'China-first sourcing clusters, factory vs marketplace identity & compliance checklists';
      root.innerHTML = renderSuppliers(state, filters);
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
    case 'access':
      if (!canManageUsers(authProfile)) {
        currentView = 'overview';
        titleEl.textContent = 'Control Tower';
        subEl.textContent = 'Precision unit economics, pilot cap enforcement & leakage protection';
        root.innerHTML = renderOverview(state);
        toast('Access & Roles requires Buyer Admin permission', 'fail');
        break;
      }
      titleEl.textContent = 'Access & Roles';
      subEl.textContent = 'Approve pending sign-ins, bind suppliers, and manage RBAC permissions';
      root.innerHTML = renderAccessControl(adminUsers, state.suppliers, authProfile, usersLoading);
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
  if (viewId === 'access' && !canManageUsers(authProfile)) {
    toast('Access & Roles is restricted to Buyer Admin', 'fail');
    return;
  }
  currentView = viewId;
  el('sidebar').classList.remove('open');
  renderView();
  if (viewId === 'access') {
    refreshUsersDirectory();
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function openQuoteFormDrawer({ quoteId = null, rfqId = null, skuId = null }) {
  const existing = quoteId ? state.quotes.find((q) => q.id === quoteId) : null;
  const isSupplier = state.settings.viewRole === 'supplier';
  const supOptions = state.suppliers
    .map((s) => `<option value="${esc(s.id)}" ${(existing?.supplierId || (isSupplier ? state.settings.previewSupplierId : '')) === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.channel)})</option>`)
    .join('');

  const skuOptions = isSupplier
    ? state.rfqs
        .filter((r) => !rfqId || r.id === rfqId)
        .map((r) => `<option value="${esc(r.skuId)}" ${(existing?.skuId || skuId) === r.skuId ? 'selected' : ''}>${esc(r.skuId)} - ${esc(r.skuTitle || r.title)}</option>`)
        .join('') || `<option value="${esc(existing?.skuId || skuId || '')}">${esc(existing?.skuId || skuId || '')}</option>`
    : state.skus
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
    title: `${sku?.title || po.skuTitle || po.skuId} (${po.qty} units)`,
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

async function hydrateSessionForUser(fbUser) {
  fbUserCurrent = fbUser;
  if (profileUnsub) {
    profileUnsub();
    profileUnsub = null;
  }

  if (!fbUser) {
    authProfile = null;
    adminUsers = [];
    state = fallbackInitialState();
    closeDrawer();
    showAuthScreen('signin');
    return;
  }

  showAuthScreen('loading');
  try {
    authProfile = await ensureUserProfile(fbUser);
  } catch (err) {
    showAuthScreen('signin', formatErrorToast(err, 'Unable to load account profile.'));
    return;
  }

  // Subscribe to live profile changes so approvals/revocations apply immediately
  profileUnsub = subscribeUserProfile(
    fbUser.uid,
    async (updatedDoc) => {
      const prevKey = authProfile ? `${authProfile.role}:${authProfile.status}:${authProfile.supplierId}` : '';
      authProfile = {
        ...authProfile,
        displayName: updatedDoc.displayName || authProfile.displayName,
        role: updatedDoc.role || 'pending',
        status: updatedDoc.status || 'pending',
        supplierId: updatedDoc.supplierId || '',
      };
      const nextKey = `${authProfile.role}:${authProfile.status}:${authProfile.supplierId}`;
      if (prevKey !== nextKey) {
        await enterWorkspaceForProfile();
      } else {
        renderAccountFooter();
      }
    },
    () => {
      // Non-fatal fallback
    }
  );

  await enterWorkspaceForProfile();
}

async function enterWorkspaceForProfile() {
  if (!authProfile) {
    showAuthScreen('signin');
    return;
  }

  if (authProfile.status !== 'active' || authProfile.role === 'pending') {
    state = fallbackInitialState();
    closeDrawer();
    showAuthScreen('pending');
    return;
  }

  if (authProfile.role === 'supplier' && !authProfile.supplierId) {
    state = fallbackInitialState();
    closeAuthAndShowPendingMessage('Your supplier account is awaiting a Supplier ID assignment from a Buyer Admin.');
    return;
  }

  try {
    const loaded = await loadWorkspaceState(authProfile, isActiveAdmin(authProfile) ? adminPreviewRole : null);
    if (!loaded) {
      showAuthScreen('pending');
      return;
    }
    state = loaded;
    adminPreviewRole = isActiveAdmin(authProfile) ? 'buyer' : isSupplierRole(authProfile) ? 'supplier' : 'buyer';
    currentView = isSupplierRole(authProfile) ? 'sup-home' : 'overview';
    showAppShell();
    renderView();
    if (canManageUsers(authProfile)) {
      refreshUsersDirectory();
    }
  } catch (err) {
    showAuthScreen('signin', formatErrorToast(err, 'Failed to load workspace data.'));
  }
}

function closeAuthAndShowPendingMessage(msg) {
  showAuthScreen('pending');
  el('auth-pending-desc').textContent = msg;
}

// Event Delegation
document.addEventListener('click', async (e) => {
  if (e.target.closest('#btn-google-signin')) {
    const btn = e.target.closest('#btn-google-signin');
    btn.disabled = true;
    try {
      await signInWithGoogle();
    } catch (err) {
      showAuthScreen('signin', formatErrorToast(err, 'Google sign-in was cancelled or blocked.'));
    } finally {
      btn.disabled = false;
    }
    return;
  }

  if (e.target.closest('#btn-signout') || e.target.closest('#btn-auth-signout-pending')) {
    try {
      await signOutUser();
      toast('Signed out cleanly');
    } catch (err) {
      toast(formatErrorToast(err, 'Sign out failed'), 'fail');
    }
    return;
  }

  if (e.target.closest('#btn-auth-refresh')) {
    if (fbUserCurrent) {
      await hydrateSessionForUser(fbUserCurrent);
      toast('Checked access status');
    }
    return;
  }

  const navBtn = e.target.closest('[data-nav]');
  if (navBtn) {
    navigate(navBtn.dataset.nav);
    return;
  }

  const opsTabBtn = e.target.closest('[data-ops-tab]');
  if (opsTabBtn) {
    opsTab = opsTabBtn.dataset.opsTab;
    renderView();
    return;
  }

  if (currentView === 'operations' && handleOperationsClick(e, state, renderView, (msg) => toast(msg, 'pass'))) {
    return;
  }

  const precBtn = e.target.closest('.prec-btn');
  if (precBtn) {
    state.settings.precision = Number(precBtn.dataset.prec);
    if (canEditSettings(authProfile)) {
      saveSettingsDoc(state.settings).catch((err) => toast(formatErrorToast(err), 'fail'));
    }
    renderView();
    if (activeDrawer?.type === 'sku') {
      el('drawer-body').innerHTML = renderSkuDrawer(state, activeDrawer.skuId, activeDrawer.quoteId);
    }
    return;
  }

  const roleBtn = e.target.closest('[data-role]');
  if (roleBtn) {
    if (!isActiveAdmin(authProfile)) {
      toast('Only Buyer Admin can switch preview mode', 'fail');
      return;
    }
    adminPreviewRole = roleBtn.dataset.role;
    closeDrawer();
    currentView = adminPreviewRole === 'supplier' ? 'sup-home' : 'overview';
    renderView();
    toast(adminPreviewRole === 'supplier' ? 'Previewing isolated Supplier View' : 'Returned to Buyer Admin view');
    return;
  }

  if (e.target.id === 'banner-return-buyer') {
    if (isActiveAdmin(authProfile)) {
      adminPreviewRole = 'buyer';
      currentView = 'overview';
      renderView();
    }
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
    const safeClone = { ...state };
    delete safeClone.authProfile;
    downloadTextFile(`m2commerce-supplyos-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(safeClone, null, 2), 'application/json');
    toast('Downloaded JSON backup', 'pass');
    return;
  }

  if (e.target.id === 'btn-reset-demo') {
    if (!canEditSettings(authProfile)) {
      toast('Only Buyer Admin can reset baseline seed data', 'fail');
      return;
    }
    try {
      await seedBaselineData(authProfile, { force: true });
      state = await loadWorkspaceState(authProfile, adminPreviewRole);
      closeDrawer();
      renderView();
      toast('Reset Firestore workspace to baseline seed', 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to reset baseline'), 'fail');
    }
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
  else if (action === 'refresh-users') {
    await refreshUsersDirectory();
  } else if (action === 'save-user-role') {
    const uid = act.dataset.uid;
    const row = document.querySelector(`tr[data-user-row="${CSS.escape(uid)}"]`);
    if (!row) return;
    const role = row.querySelector('.rbac-role-select')?.value;
    const status = row.querySelector('.rbac-status-select')?.value;
    const supplierId = row.querySelector('.rbac-supplier-select')?.value || '';
    act.disabled = true;
    try {
      await updateUserRole(uid, { role, status, supplierId });
      await logAndRenderAudit(`Updated role -> ${role} (${status})`, uid, supplierId || 'Global');
      await refreshUsersDirectory();
      toast('User access updated', 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to update user role'), 'fail');
    } finally {
      act.disabled = false;
    }
  } else if (action === 'open-sku') {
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
      title: 'Live Firestore Schema & RBAC',
      html: renderSchemaDrawer(),
    });
  } else if (action === 'open-po') {
    openPoDetailDrawer(act.dataset.id);
  } else if (action === 'new-quote') {
    openQuoteFormDrawer({ rfqId: act.dataset.rfq, skuId: act.dataset.sku });
  } else if (action === 'edit-quote') {
    openQuoteFormDrawer({ quoteId: act.dataset.id });
  } else if (action === 'award-quote') {
    if (!canAwardQuote(authProfile)) {
      toast('Only Buyer Admin can award quotes', 'fail');
      return;
    }
    const q = state.quotes.find((x) => x.id === act.dataset.id);
    if (!q) return;
    const sku = state.skus.find((s) => s.id === q.skuId);
    const qty = Number(act.dataset.qty || q.proposedQty || q.moq || 10);
    if (q.moq && qty < q.moq) {
      toast(`Blocked: Target qty ${qty} is below supplier MOQ ${q.moq}`, 'fail');
      return;
    }
    try {
      const updates = [];
      for (const x of state.quotes) {
        if (x.rfqId === q.rfqId && x.status === 'Awarded' && x.id !== q.id) {
          x.status = 'Comparing';
          updates.push(saveQuoteDoc(x));
        }
      }
      q.status = 'Awarded';
      updates.push(saveQuoteDoc(q));
      if (sku) {
        sku.defaultQuoteId = q.id;
        sku.proposedQty = qty;
        updates.push(saveSkuDoc(sku));
      }
      const existingPo = state.pos.find((p) => p.skuId === q.skuId && p.status !== 'Cancelled');
      if (existingPo) {
        existingPo.quoteId = q.id;
        existingPo.supplierId = q.supplierId;
        existingPo.qty = qty;
        existingPo.skuTitle = sku?.title || existingPo.skuTitle || q.skuId;
        updates.push(savePoDoc(existingPo, sku?.title || ''));
      } else {
        const newPo = {
          id: generateId('PO-2026', state.pos),
          rfqId: q.rfqId,
          skuId: q.skuId,
          skuTitle: sku?.title || q.skuId,
          supplierId: q.supplierId,
          quoteId: q.id,
          qty,
          status: 'Draft',
          eta: '2027-02-15',
          incoterm: q.incoterm,
          milestones: [],
          notes: `Draft created from awarded quote ${q.id}.`,
        };
        state.pos.push(newPo);
        updates.push(savePoDoc(newPo, sku?.title || ''));
      }
      await Promise.all(updates);
      await logAndRenderAudit(`Awarded quote ${q.id}`, q.skuId, `${qty} units · ${q.incoterm}`);
      renderView();
      toast(`Awarded ${q.id} & synced Draft PO`, 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Award failed'), 'fail');
    }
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
          <div class="field">
            <label>Invited Suppliers (Only invited suppliers can view this RFQ)</label>
            <div class="checkbox-grid">
              ${state.suppliers.map((s) => `<label class="check-item" style="padding:6px 8px;font-size:11.5px;"><span>${esc(s.id)} · ${esc(s.name)}</span><input type="checkbox" name="invitedSupplierIds" value="${esc(s.id)}" /></label>`).join('')}
            </div>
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
function applyOperationsFilters() {
  const searchEl = document.querySelector('[data-ops-filter]');
  const sourceEl = document.querySelector('[data-ops-source]');
  const query = (searchEl?.value || '').trim().toLowerCase();
  const source = (sourceEl?.value || '').trim().toLowerCase();
  document.querySelectorAll('.ops-table tbody tr').forEach((row) => {
    const textMatch = !query || row.textContent.toLowerCase().includes(query);
    const rowSource = (row.dataset.source || '').toLowerCase();
    const sourceMatch = !source || rowSource.includes(source);
    row.style.display = textMatch && sourceMatch ? '' : 'none';
  });
}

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
    return;
  }
  if (e.target.matches('[data-ops-filter]')) {
    applyOperationsFilters();
  }
});

document.addEventListener('change', async (e) => {
  if (e.target.matches('[data-ops-source]')) {
    applyOperationsFilters();
    return;
  }
  if (e.target.classList.contains('rbac-role-select')) {
    const uid = e.target.dataset.uid;
    const row = document.querySelector(`tr[data-user-row="${CSS.escape(uid)}"]`);
    const supSel = row?.querySelector('.rbac-supplier-select');
    if (supSel) {
      supSel.disabled = e.target.value !== 'supplier';
      if (e.target.value !== 'supplier') supSel.value = '';
    }
    return;
  }

  if (e.target.id === 'preview-supplier-select') {
    if (!isActiveAdmin(authProfile)) return;
    state.settings.previewSupplierId = e.target.value;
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
      try {
        await updateSupplierDocsChecklist(sup.id, sup.docs);
        await logAndRenderAudit(`Updated compliance doc ${e.target.dataset.docKey}`, sup.id, e.target.checked ? 'Checked' : 'Unchecked');
        renderView();
        toast('Compliance checklist saved', 'pass');
      } catch (err) {
        sup.docs[e.target.dataset.docKey] = !e.target.checked;
        renderView();
        toast(formatErrorToast(err, 'Permission denied'), 'fail');
      }
    }
    return;
  }
  if (e.target.classList.contains('po-qty-input')) {
    const po = state.pos.find((p) => p.id === e.target.dataset.poId);
    if (po) {
      const prevQty = po.qty;
      const nextQty = Math.max(1, Number(e.target.value) || 1);
      po.qty = nextQty;
      const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);
      try {
        await savePoDoc(po);
        await logAndRenderAudit('Updated PO qty', po.id, `${nextQty} units (total ${portfolio.totalUnits}/${portfolio.maxUnits})`);
        renderView();
        if (portfolio.capBreached) toast('Pilot cap breached! Reduce qty before approval.', 'fail');
      } catch (err) {
        po.qty = prevQty;
        renderView();
        toast(formatErrorToast(err, 'Failed to update PO qty'), 'fail');
      }
    }
    return;
  }
  if (e.target.classList.contains('po-status-select')) {
    const po = state.pos.find((p) => p.id === e.target.dataset.poId);
    if (po) {
      const prevStatus = po.status;
      const nextStatus = e.target.value;
      if (!['Draft', 'Compliance Gate'].includes(nextStatus) && !canPromotePo(authProfile)) {
        toast('Only Buyer Admin can approve or lock POs past Compliance Gate.', 'fail');
        renderView();
        return;
      }
      const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);
      if (['Quote Locked', 'Deposit Paid (30%)', 'In Production'].includes(nextStatus) && portfolio.capBreached) {
        toast('Cannot approve PO while aggregate pilot cap is breached!', 'fail');
        renderView();
        return;
      }
      po.status = nextStatus;
      try {
        await savePoDoc(po);
        await logAndRenderAudit(`PO status -> ${nextStatus}`, po.id, '');
        renderView();
        toast(`${po.id} moved to ${nextStatus}`, 'pass');
      } catch (err) {
        po.status = prevStatus;
        renderView();
        toast(formatErrorToast(err, 'Failed to update PO stage'), 'fail');
      }
    }
  }
});

// Form Submissions
document.addEventListener('submit', async (e) => {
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
        const matched = quote.priceTiers.find((t) => sku.proposedQty >= t.minQty);
        if (matched) matched.unitPrice = quote.unitPrice;
      }
    }

    try {
      await saveSkuDoc(sku);
      if (quote && (quote.status !== 'Awarded' || isActiveAdmin(authProfile))) {
        await saveQuoteDoc(quote);
      }
      const econ = calculateUnitEconomics({ sku, quote, settings: state.settings, qtyOverride: sku.proposedQty });
      await logAndRenderAudit('Updated SKU economics', sku.id, `Contrib ${formatInr(econ.contributionUnit, state.settings.precision)}/u`);
      el('drawer-body').innerHTML = renderSkuDrawer(state, sku.id, quote?.id);
      renderView();
      toast('Saved & recalculated to 10^-6 precision', 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to save SKU economics'), 'fail');
    }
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
    try {
      await saveSupplierDoc(sup);
      await logAndRenderAudit('Updated supplier verification', sup.id, `${sup.entityType} · ${sup.verificationStatus}`);
      closeDrawer();
      renderView();
      toast('Supplier record saved', 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to save supplier'), 'fail');
    }
    return;
  }

  if (e.target.id === 'new-supplier-form') {
    const newId = generateId('SUP-CN', state.suppliers);
    const newSup = {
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
      notes: 'Added via SupplyOS onboarding form.',
    };
    try {
      await saveSupplierDoc(newSup);
      state.suppliers.push(newSup);
      await logAndRenderAudit('Added CN supplier', newId, newSup.name);
      closeDrawer();
      renderView();
      toast(`Created ${newId}`, 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to create supplier'), 'fail');
    }
    return;
  }

  if (e.target.id === 'new-sku-form') {
    const newId = generateId('IR', state.skus);
    const newSku = {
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
    };
    try {
      await saveSkuDoc(newSku);
      state.skus.push(newSku);
      await logAndRenderAudit('Added candidate SKU', newId, newSku.title);
      closeDrawer();
      renderView();
      toast(`Created ${newId} (missing fields kept null)`, 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to create SKU'), 'fail');
    }
    return;
  }

  if (e.target.id === 'new-rfq-form') {
    const skuId = String(fd.get('skuId'));
    const sku = state.skus.find((s) => s.id === skuId);
    const invitedSupplierIds = fd.getAll('invitedSupplierIds').map(String).filter(Boolean);
    const newId = generateId('RFQ-2026', state.rfqs);
    const newRfq = {
      id: newId,
      skuId,
      skuTitle: sku?.title || skuId,
      title: String(fd.get('title')).trim(),
      targetQty: Number(fd.get('targetQty')) || 20,
      targetIncoterms: String(fd.get('targetIncoterms')).trim(),
      deadline: String(fd.get('deadline')),
      status: 'Open Draft',
      requirements: String(fd.get('requirements')).trim(),
      invitedSupplierIds,
    };
    try {
      await saveRfqDoc(newRfq, sku?.title || '');
      state.rfqs.unshift(newRfq);
      await logAndRenderAudit('Created RFQ', newId, `${newRfq.targetQty} units`);
      closeDrawer();
      renderView();
      toast(`Created ${newId}`, 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to create RFQ'), 'fail');
    }
    return;
  }

  if (e.target.id === 'quote-form') {
    const qId = e.target.dataset.quoteId;
    const isSupplierView = state.settings.viewRole === 'supplier';
    const isRealSupplier = isSupplierRole(authProfile);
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
        if (!isSupplierView) {
          q.freightRatePerKgInr = String(fd.get('freightRatePerKgInr')).trim();
          q.exwPickupInr = String(fd.get('exwPickupInr')).trim();
          q.chaFeeInr = String(fd.get('chaFeeInr')).trim();
        }
        try {
          await saveQuoteDoc(q, { isSupplierEdit: isRealSupplier });
          await logAndRenderAudit('Revised quote', q.id, `${q.currency} ${q.unitPrice} · ${q.incoterm}`);
        } catch (err) {
          toast(formatErrorToast(err, 'Failed to save quote revision'), 'fail');
          return;
        }
      }
    } else {
      const newId = `QT-${Date.now().toString().slice(-5)}`;
      const skuId = String(fd.get('skuId'));
      const supId = isSupplierView ? state.settings.previewSupplierId : String(fd.get('supplierId'));
      const uPrice = String(fd.get('unitPrice')).trim();
      const rfqId = e.target.dataset.rfqId || '';
      const newQuote = {
        id: newId,
        rfqId,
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
        freightRatePerKgInr: isSupplierView ? state.settings.logistics.airCargoRatePerKgInr : String(fd.get('freightRatePerKgInr')).trim(),
        freightUnitInrOverride: null,
        inspectionFeeInr: '1200.000',
        wireFeeInr: state.settings.fx.wireFeeInr,
        exwPickupInr: isSupplierView ? '0' : String(fd.get('exwPickupInr')).trim(),
        chaFeeInr: isSupplierView ? state.settings.logistics.defaultChaFeeInr : String(fd.get('chaFeeInr')).trim(),
        leadTimeDays: Number(fd.get('leadTimeDays')) || 15,
        status: 'Comparing',
        sourceTag: isSupplierView ? 'Supplier Portal Submission' : 'Buyer Entry',
      };
      try {
        await saveQuoteDoc(newQuote, { isSupplierEdit: false });
        state.quotes.push(newQuote);
        if (!isRealSupplier && rfqId) {
          const rfq = state.rfqs.find((r) => r.id === rfqId);
          if (rfq) {
            rfq.invitedSupplierIds = [...new Set([...(rfq.invitedSupplierIds || []), supId])];
            await saveRfqDoc(rfq, rfq.skuTitle || '');
          }
        }
        await logAndRenderAudit('Logged new quote', newId, `${newQuote.currency} ${uPrice}`);
      } catch (err) {
        toast(formatErrorToast(err, 'Failed to create quote'), 'fail');
        return;
      }
    }
    closeDrawer();
    renderView();
    toast('Quote saved & normalized', 'pass');
    return;
  }

  if (e.target.id === 'new-po-form') {
    const quote = state.quotes.find((q) => q.id === String(fd.get('quoteId')));
    if (!quote) return;
    const sku = state.skus.find((s) => s.id === quote.skuId);
    const qty = Math.max(1, Number(fd.get('qty')) || 1);
    const newPo = {
      id: generateId('PO-2026', state.pos),
      rfqId: quote.rfqId,
      skuId: quote.skuId,
      skuTitle: sku?.title || quote.skuId,
      supplierId: quote.supplierId,
      quoteId: quote.id,
      qty,
      status: 'Draft',
      eta: String(fd.get('eta')),
      incoterm: quote.incoterm,
      milestones: [],
      notes: 'Draft PO: verify compliance docs & cap guard before deposit.',
    };
    try {
      await savePoDoc(newPo, sku?.title || '');
      state.pos.push(newPo);
      const portfolio = evaluatePilotPortfolio(state.pos, state.skus, state.quotes, state.settings);
      await logAndRenderAudit('Drafted PO', newPo.id, `${qty} units`);
      closeDrawer();
      renderView();
      toast(portfolio.capBreached ? 'Draft added. WARNING: pilot cap breached!' : `Created ${newPo.id}`, portfolio.capBreached ? 'fail' : 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to create PO'), 'fail');
    }
    return;
  }

  if (e.target.id === 'settings-form') {
    if (!canEditSettings(authProfile)) {
      toast('Only Buyer Admin can edit global assumptions', 'fail');
      return;
    }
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
    try {
      await saveSettingsDoc(state.settings);
      await logAndRenderAudit('Updated global FX/cost assumptions', 'Settings', `USD ${state.settings.fx.usdInr} · Spread ${state.settings.fx.bankSpreadPct}%`);
      renderView();
      toast('Global assumptions applied: all SKUs recalculated', 'pass');
    } catch (err) {
      toast(formatErrorToast(err, 'Failed to save settings'), 'fail');
    }
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !el('drawer').classList.contains('hidden')) {
    closeDrawer();
  }
});

// Boot Firebase Auth & RBAC Gate
showAuthScreen('loading');
initFirebase()
  .then(() => {
    watchAuthState((fbUser) => {
      hydrateSessionForUser(fbUser);
    });
  })
  .catch((err) => {
    showAuthScreen('signin', formatErrorToast(err, 'Could not initialize Firebase authentication.'));
  });
