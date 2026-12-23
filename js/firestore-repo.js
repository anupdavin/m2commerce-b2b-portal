/**
 * M2Commerce SupplyOS - Firestore Repository Layer
 * Enforces blueprint payload shapes, server timestamps, and role-isolated queries.
 * Supplier accounts NEVER query /settings, /skus, /auditLogs, or other suppliers' docs.
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { getFirebaseSync, handleFirestoreError, OperationType } from './firebase.js';
import { isBuyerRole, isSupplierRole, isActiveAdmin } from './auth.js';
import {
  INITIAL_SETTINGS,
  INITIAL_SUPPLIERS,
  INITIAL_SKUS,
  INITIAL_QUOTES,
  INITIAL_RFQS,
  INITIAL_POS,
  INITIAL_AUDIT_LOG,
} from './seed.js';

function clip(val, maxLen) {
  return String(val ?? '').trim().slice(0, maxLen);
}

function nullableStr(val, maxLen = 32) {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  return String(val).trim().slice(0, maxLen);
}

function nullableNum(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function sanitizeDocsMap(docs) {
  return {
    businessLicense: Boolean(docs?.businessLicense),
    exportLicense: Boolean(docs?.exportLicense),
    materialCert: Boolean(docs?.materialCert),
    ipClearance: Boolean(docs?.ipClearance),
    labelingSpec: Boolean(docs?.labelingSpec),
    bisQcoChecked: Boolean(docs?.bisQcoChecked),
  };
}

function sanitizeSettingsPayload(settings) {
  const prec = Number(settings?.precision);
  return {
    precision: [2, 3, 4, 5].includes(prec) ? prec : 3,
    fx: { ...settings.fx },
    logistics: { ...settings.logistics },
    customs: { ...settings.customs },
    domestic: { ...settings.domestic },
    gates: { ...settings.gates },
    stressShocks: { ...settings.stressShocks },
    updatedAt: serverTimestamp(),
  };
}

function sanitizeSupplierPayload(sup) {
  const safeUrl = (u) => {
    const s = clip(u, 600);
    if (!s || /^https?:\/\//i.test(s) || /^\.\/assets\//.test(s)) return s;
    return '';
  };
  return {
    id: clip(sup.id, 64),
    name: clip(sup.name, 160) || 'Unnamed Supplier',
    country: clip(sup.country || 'CN', 10),
    city: clip(sup.city || 'Unknown', 100),
    province: clip(sup.province || '', 100),
    channel: clip(sup.channel || 'Alibaba', 50),
    entityType: clip(sup.entityType || 'Marketplace Card', 60),
    verificationStatus: ['Verified', 'In Review', 'Unverified', 'Blocked'].includes(sup.verificationStatus)
      ? sup.verificationStatus
      : 'Unverified',
    incotermDefault: ['FOB', 'EXW', 'CIF', 'DDP'].includes(sup.incotermDefault)
      ? sup.incotermDefault
      : 'FOB',
    paymentTerms: clip(sup.paymentTerms || '', 200),
    leadTimeDays: Number(sup.leadTimeDays) || 0,
    sampleLeadDays: Number(sup.sampleLeadDays) || 0,
    defectPolicy: clip(sup.defectPolicy || '', 200),
    tradeAssurance: Boolean(sup.tradeAssurance),
    evidenceId: clip(sup.evidenceId || '', 80),
    listingUrl: safeUrl(sup.listingUrl),
    categories: Array.isArray(sup.categories)
      ? sup.categories.slice(0, 10).map((c) => clip(c, 60)).filter(Boolean)
      : [],
    scorecard: sup.scorecard && typeof sup.scorecard === 'object'
      ? {
          reliability: Number(sup.scorecard.reliability) || 50,
          pricing: Number(sup.scorecard.pricing) || 50,
          moqFlex: Number(sup.scorecard.moqFlex) || 50,
          communication: Number(sup.scorecard.communication) || 50,
          compliance: Number(sup.scorecard.compliance) || 30,
        }
      : { reliability: 50, pricing: 50, moqFlex: 50, communication: 50, compliance: 30 },
    docs: sanitizeDocsMap(sup.docs),
    notes: clip(sup.notes || '', 1500),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeSkuPayload(sku) {
  const safeImg = (u) => {
    const s = clip(u, 300);
    if (!s || /^https?:\/\//i.test(s) || /^\.\/assets\//.test(s)) return s;
    return '';
  };
  return {
    id: clip(sku.id, 64),
    title: clip(sku.title, 200) || 'Untitled SKU',
    category: clip(sku.category || 'General', 80),
    image: safeImg(sku.image),
    hsnCode: clip(sku.hsnCode || '', 32),
    bcdPct: nullableStr(sku.bcdPct),
    igstPct: nullableStr(sku.igstPct),
    outputGstPct: nullableStr(sku.outputGstPct),
    indianBenchmarkInr: nullableStr(sku.indianBenchmarkInr),
    benchmarkNote: clip(sku.benchmarkNote || '', 300),
    sellingPriceInr: nullableStr(sku.sellingPriceInr),
    packagingInr: nullableStr(sku.packagingInr),
    deliveryInr: nullableStr(sku.deliveryInr),
    marketplaceFeePct: nullableStr(sku.marketplaceFeePct),
    marketplaceFixedInr: nullableStr(sku.marketplaceFixedInr),
    paymentGatewayPct: nullableStr(sku.paymentGatewayPct),
    cacInr: nullableStr(sku.cacInr),
    rtoRatePct: nullableStr(sku.rtoRatePct),
    defectRatePct: nullableStr(sku.defectRatePct),
    reverseShipInr: nullableStr(sku.reverseShipInr),
    packedWeightGrams: nullableNum(sku.packedWeightGrams),
    lengthCm: nullableNum(sku.lengthCm),
    widthCm: nullableNum(sku.widthCm),
    heightCm: nullableNum(sku.heightCm),
    complianceStatus: clip(sku.complianceStatus || 'Pending Audit', 40),
    complianceNotes: clip(sku.complianceNotes || '', 600),
    evidenceTier: clip(sku.evidenceTier || '', 120),
    defaultQuoteId: nullableStr(sku.defaultQuoteId, 64),
    proposedQty: Math.max(0, Number(sku.proposedQty) || 0),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeRfqPayload(rfq, skuTitle = '') {
  const invited = Array.isArray(rfq.invitedSupplierIds)
    ? [...new Set(rfq.invitedSupplierIds.map((id) => clip(id, 64)).filter(Boolean))].slice(0, 25)
    : [];
  return {
    id: clip(rfq.id, 64),
    skuId: clip(rfq.skuId, 64),
    skuTitle: clip(rfq.skuTitle || skuTitle || rfq.skuId, 200),
    title: clip(rfq.title, 200) || 'RFQ Request',
    targetQty: Math.max(1, Number(rfq.targetQty) || 1),
    targetIncoterms: clip(rfq.targetIncoterms || '', 100),
    deadline: clip(rfq.deadline || '', 32),
    status: clip(rfq.status || 'Open Draft', 40),
    requirements: clip(rfq.requirements || '', 1500),
    invitedSupplierIds: invited,
    updatedAt: serverTimestamp(),
  };
}

function sanitizeQuotePayload(q) {
  return {
    id: clip(q.id, 64),
    rfqId: clip(q.rfqId || '', 64),
    skuId: clip(q.skuId, 64),
    supplierId: clip(q.supplierId, 64),
    label: clip(q.label, 160) || 'Supplier Quote',
    currency: ['USD', 'CNY', 'INR'].includes(q.currency) ? q.currency : 'USD',
    incoterm: ['FOB', 'EXW', 'CIF', 'DDP'].includes(q.incoterm) ? q.incoterm : 'FOB',
    unitPrice: nullableStr(q.unitPrice),
    priceTiers: Array.isArray(q.priceTiers) ? q.priceTiers.slice(0, 10) : [],
    unitAddonForeign: nullableStr(q.unitAddonForeign),
    moq: nullableNum(q.moq),
    proposedQty: nullableNum(q.proposedQty),
    packedWeightGrams: nullableNum(q.packedWeightGrams),
    lengthCm: nullableNum(q.lengthCm),
    widthCm: nullableNum(q.widthCm),
    heightCm: nullableNum(q.heightCm),
    freightRatePerKgInr: nullableStr(q.freightRatePerKgInr),
    freightUnitInrOverride: nullableStr(q.freightUnitInrOverride),
    inspectionFeeInr: nullableStr(q.inspectionFeeInr),
    wireFeeInr: nullableStr(q.wireFeeInr),
    exwPickupInr: nullableStr(q.exwPickupInr),
    chaFeeInr: nullableStr(q.chaFeeInr),
    leadTimeDays: nullableNum(q.leadTimeDays),
    sampleCostUsd: nullableStr(q.sampleCostUsd),
    status: ['Comparing', 'Shortlisted', 'Awarded', 'Rejected', 'Blocked'].includes(q.status)
      ? q.status
      : 'Comparing',
    sourceTag: clip(q.sourceTag || '', 160),
    updatedAt: serverTimestamp(),
  };
}

function sanitizePoPayload(po, skuTitle = '') {
  return {
    id: clip(po.id, 64),
    rfqId: clip(po.rfqId || '', 64),
    skuId: clip(po.skuId, 64),
    skuTitle: clip(po.skuTitle || skuTitle || po.skuId, 200),
    supplierId: clip(po.supplierId, 64),
    quoteId: clip(po.quoteId, 64),
    qty: Math.max(1, Number(po.qty) || 1),
    status: po.status || 'Draft',
    eta: clip(po.eta || '', 32),
    incoterm: clip(po.incoterm || 'FOB', 80),
    milestones: Array.isArray(po.milestones) ? po.milestones.slice(0, 15) : [],
    notes: clip(po.notes || '', 1000),
    updatedAt: serverTimestamp(),
  };
}

function computeSeedInvitedSuppliers(rfqId) {
  const ids = new Set();
  for (const q of INITIAL_QUOTES) {
    if (q.rfqId === rfqId && q.supplierId) ids.add(q.supplierId);
  }
  for (const p of INITIAL_POS) {
    if (p.rfqId === rfqId && p.supplierId) ids.add(p.supplierId);
  }
  return [...ids];
}

export async function seedBaselineData(profile, { force = false } = {}) {
  if (!isActiveAdmin(profile)) {
    throw new Error('Only Buyer Admin can initialize or reset workspace seed data.');
  }
  const { db } = getFirebaseSync();
  const sentinelRef = doc(db, 'meta', 'seedStatus');

  if (!force) {
    try {
      const snap = await getDoc(sentinelRef);
      if (snap.exists() && snap.data()?.seeded === true) {
        return false;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'meta/seedStatus');
    }
  }

  const skuTitleMap = new Map(INITIAL_SKUS.map((s) => [s.id, s.title]));

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'global'), sanitizeSettingsPayload(INITIAL_SETTINGS));

    for (const sup of INITIAL_SUPPLIERS) {
      batch.set(doc(db, 'suppliers', sup.id), sanitizeSupplierPayload(sup));
    }
    for (const sku of INITIAL_SKUS) {
      batch.set(doc(db, 'skus', sku.id), sanitizeSkuPayload(sku));
    }
    for (const rfq of INITIAL_RFQS) {
      batch.set(
        doc(db, 'rfqs', rfq.id),
        sanitizeRfqPayload(
          { ...rfq, invitedSupplierIds: computeSeedInvitedSuppliers(rfq.id) },
          skuTitleMap.get(rfq.skuId)
        )
      );
    }
    for (const q of INITIAL_QUOTES) {
      batch.set(doc(db, 'quotes', q.id), sanitizeQuotePayload(q));
    }
    for (const po of INITIAL_POS) {
      batch.set(
        doc(db, 'purchaseOrders', po.id),
        sanitizePoPayload(po, skuTitleMap.get(po.skuId))
      );
    }
    const seedEventId = `AUD-SEED-${Date.now()}`;
    batch.set(doc(db, 'auditLogs', seedEventId), {
      id: seedEventId,
      actorUid: profile.uid,
      actor: clip(profile.displayName || 'Buyer Admin', 140),
      actorRole: profile.role,
      action: force ? 'Reset M2Commerce SupplyOS to baseline seed' : 'Initialized M2Commerce SupplyOS Firestore workspace',
      target: 'Baseline Policy v2',
      delta: `${INITIAL_SUPPLIERS.length} suppliers / ${INITIAL_SKUS.length} SKUs / ${INITIAL_POS.length} POs`,
      ts: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });

    batch.set(sentinelRef, {
      seeded: true,
      seededBy: profile.uid,
      version: 2,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'meta/seedStatus');
  }
}

export async function loadWorkspaceState(profile, currentViewRole = null) {
  const { db } = getFirebaseSync();

  if (isBuyerRole(profile)) {
    // Check one-time seed sentinel for Buyer Admin
    let settingsDoc = null;
    try {
      const sSnap = await getDoc(doc(db, 'settings', 'global'));
      if (sSnap.exists()) {
        settingsDoc = sSnap.data();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, 'settings/global');
    }

    if (!settingsDoc && isActiveAdmin(profile)) {
      await seedBaselineData(profile, { force: false });
      try {
        const retrySnap = await getDoc(doc(db, 'settings', 'global'));
        if (retrySnap.exists()) settingsDoc = retrySnap.data();
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'settings/global');
      }
    }

    const fetchList = async (colName, max = 150) => {
      try {
        const snap = await getDocs(query(collection(db, colName), limit(max)));
        return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colName);
      }
    };

    const [suppliers, skus, rfqs, quotes, pos, auditLogs] = await Promise.all([
      fetchList('suppliers', 100),
      fetchList('skus', 100),
      fetchList('rfqs', 100),
      fetchList('quotes', 150),
      fetchList('purchaseOrders', 100),
      (async () => {
        try {
          const snap = await getDocs(
            query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80))
          );
          return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'auditLogs');
        }
      })(),
    ]);

    const mergedSettings = settingsDoc
      ? {
          ...JSON.parse(JSON.stringify(INITIAL_SETTINGS)),
          ...settingsDoc,
          viewRole: currentViewRole || 'buyer',
          previewSupplierId: suppliers[0]?.id || INITIAL_SETTINGS.previewSupplierId,
        }
      : {
          ...JSON.parse(JSON.stringify(INITIAL_SETTINGS)),
          viewRole: 'buyer',
        };

    // Sort deterministically by ID for stable ledger ordering
    const byId = (a, b) => String(a.id).localeCompare(String(b.id));
    suppliers.sort(byId);
    skus.sort(byId);
    rfqs.sort(byId);
    quotes.sort(byId);
    pos.sort(byId);

    return {
      version: 2,
      needsSeed: !settingsDoc,
      settings: mergedSettings,
      suppliers,
      skus,
      rfqs,
      quotes,
      pos,
      auditLog: auditLogs,
    };
  }

  if (isSupplierRole(profile)) {
    const supId = profile.supplierId;
    // STRICT DATA ISOLATION: Supplier never queries /settings, /skus, or /auditLogs!
    let mySupplier = null;
    try {
      const supSnap = await getDoc(doc(db, 'suppliers', supId));
      if (supSnap.exists()) {
        mySupplier = { ...supSnap.data(), id: supSnap.id };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `suppliers/${supId}`);
    }

    const [rfqsSnap, quotesSnap, posSnap] = await Promise.all([
      getDocs(query(collection(db, 'rfqs'), where('invitedSupplierIds', 'array-contains', supId), limit(50)))
        .catch((err) => handleFirestoreError(err, OperationType.LIST, 'rfqs')),
      getDocs(query(collection(db, 'quotes'), where('supplierId', '==', supId), limit(50)))
        .catch((err) => handleFirestoreError(err, OperationType.LIST, 'quotes')),
      getDocs(query(collection(db, 'purchaseOrders'), where('supplierId', '==', supId), limit(50)))
        .catch((err) => handleFirestoreError(err, OperationType.LIST, 'purchaseOrders')),
    ]);

    const rfqs = rfqsSnap.docs.map((d) => ({ ...d.data(), id: d.id }));
    const quotes = quotesSnap.docs.map((d) => ({ ...d.data(), id: d.id }));
    const pos = posSnap.docs.map((d) => ({ ...d.data(), id: d.id }));

    return {
      version: 2,
      needsSeed: false,
      settings: {
        ...JSON.parse(JSON.stringify(INITIAL_SETTINGS)),
        viewRole: 'supplier',
        previewSupplierId: supId,
      },
      suppliers: mySupplier ? [mySupplier] : [],
      skus: [], // Intentionally empty: zero buyer margin/SP/CAC data transmitted
      rfqs,
      quotes,
      pos,
      auditLog: [],
    };
  }

  return null;
}

export async function saveSettingsDoc(settings) {
  const { db } = getFirebaseSync();
  const path = 'settings/global';
  try {
    await setDoc(doc(db, 'settings', 'global'), sanitizeSettingsPayload(settings));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveSupplierDoc(supplier) {
  const { db } = getFirebaseSync();
  const path = `suppliers/${supplier.id}`;
  try {
    await setDoc(doc(db, 'suppliers', supplier.id), sanitizeSupplierPayload(supplier));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateSupplierDocsChecklist(supplierId, docs) {
  const { db } = getFirebaseSync();
  const path = `suppliers/${supplierId}`;
  try {
    await updateDoc(doc(db, 'suppliers', supplierId), {
      docs: sanitizeDocsMap(docs),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveSkuDoc(sku) {
  const { db } = getFirebaseSync();
  const path = `skus/${sku.id}`;
  try {
    await setDoc(doc(db, 'skus', sku.id), sanitizeSkuPayload(sku));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveRfqDoc(rfq, skuTitle = '') {
  const { db } = getFirebaseSync();
  const path = `rfqs/${rfq.id}`;
  try {
    await setDoc(doc(db, 'rfqs', rfq.id), sanitizeRfqPayload(rfq, skuTitle));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveQuoteDoc(quote, { isSupplierEdit = false } = {}) {
  const { db } = getFirebaseSync();
  const path = `quotes/${quote.id}`;
  if (isSupplierEdit) {
    try {
      await updateDoc(doc(db, 'quotes', quote.id), {
        label: clip(quote.label, 160) || 'Supplier Quote',
        currency: ['USD', 'CNY', 'INR'].includes(quote.currency) ? quote.currency : 'USD',
        incoterm: ['FOB', 'EXW', 'CIF', 'DDP'].includes(quote.incoterm) ? quote.incoterm : 'FOB',
        unitPrice: nullableStr(quote.unitPrice),
        priceTiers: Array.isArray(quote.priceTiers) ? quote.priceTiers.slice(0, 10) : [],
        moq: nullableNum(quote.moq),
        packedWeightGrams: nullableNum(quote.packedWeightGrams),
        lengthCm: nullableNum(quote.lengthCm),
        widthCm: nullableNum(quote.widthCm),
        heightCm: nullableNum(quote.heightCm),
        leadTimeDays: nullableNum(quote.leadTimeDays),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return;
  }

  try {
    await setDoc(doc(db, 'quotes', quote.id), sanitizeQuotePayload(quote));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function savePoDoc(po, skuTitle = '') {
  const { db } = getFirebaseSync();
  const path = `purchaseOrders/${po.id}`;
  try {
    await setDoc(doc(db, 'purchaseOrders', po.id), sanitizePoPayload(po, skuTitle));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function appendAuditLogDoc(profile, { action, target, delta = '' }) {
  const { db } = getFirebaseSync();
  const id = `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const path = `auditLogs/${id}`;
  const entry = {
    id,
    actorUid: profile.uid,
    actor: clip(profile.displayName || profile.email || 'User', 140),
    actorRole: clip(profile.role || 'pending', 40),
    action: clip(action, 240),
    target: clip(target, 120),
    delta: clip(delta, 240),
    ts: new Date().toISOString(),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'auditLogs', id), entry);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return entry;
}

export function fallbackInitialState() {
  return {
    version: 2,
    needsSeed: false,
    settings: JSON.parse(JSON.stringify(INITIAL_SETTINGS)),
    suppliers: [],
    skus: [],
    rfqs: [],
    quotes: [],
    pos: [],
    auditLog: [],
  };
}
