import { randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express from 'express';
import { Firestore, FieldValue } from '@google-cloud/firestore';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';

const PROJECT_ID = 'fourth-span-kdtd0';
const DATABASE_ID = 'ai-studio-m2commerceb2bpor-5f5b6151-bd98-4ee3-bb04-622d63050a04';
const API_KEY = defineSecret('M2C_API_KEY');
const OPENAPI = JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'));
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const DOC_KEYS = ['businessLicense', 'exportLicense', 'materialCert', 'ipClearance', 'labelingSpec', 'bisQcoChecked'];
const SUPPLIER_FIELDS = [
  'id', 'name', 'country', 'city', 'province', 'channel', 'entityType',
  'verificationStatus', 'incotermDefault', 'paymentTerms', 'leadTimeDays',
  'sampleLeadDays', 'defectPolicy', 'tradeAssurance', 'listingUrl', 'categories', 'evidenceId'
];
const VERIFICATION = new Set(['Verified', 'In Review', 'Unverified', 'Blocked']);
const INCOTERMS = new Set(['FOB', 'EXW', 'CIF', 'DDP']);
const MAX_BODY_BYTES = '64kb';

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function id(value, name = 'id') {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) throw httpError(422, `${name} must be 1–128 letters, numbers, underscores or hyphens`);
  return value;
}

function text(value, name, max, { optional = false, allowEmpty = false } = {}) {
  if (value === undefined && optional) return undefined;
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && !value.trim())) {
    throw httpError(422, `${name} must be a${allowEmpty ? '' : ' non-empty'} string of at most ${max} characters`);
  }
  return value.trim();
}

function integer(value, name, max = 1000000000) {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0 || result > max) throw httpError(422, `${name} must be a non-negative integer no greater than ${max}`);
  return result;
}

function safeEqual(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string' || !actual || !expected) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function project(doc, fields) {
  const out = {};
  for (const key of fields) {
    const value = doc[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function supplierOut(doc) {
  const item = project(doc, SUPPLIER_FIELDS);
  item.source = item.channel || 'Direct / Other';
  item.location = [item.city, item.country].filter(Boolean).join(', ');
  item.status = item.verificationStatus || 'Unverified';
  delete item.channel;
  delete item.city;
  delete item.country;
  return item;
}

function productOut(doc) {
  return {
    id: doc.id,
    name: doc.title,
    category: doc.category,
    ...(doc.image !== undefined ? { image: doc.image } : {}),
    ...(doc.hsnCode !== undefined ? { hsnCode: doc.hsnCode } : {}),
    status: doc.complianceStatus || 'Active'
  };
}

function inventoryOut(doc, fallbackSku) {
  return {
    sku: doc.sku || doc.id || fallbackSku,
    onHand: Number(doc.onHand || 0),
    reserved: Number(doc.reserved || 0),
    reorderAt: Number(doc.reorderAt || 0),
    updatedAt: doc.updatedAt?.toDate ? doc.updatedAt.toDate().toISOString() : (doc.updatedAt || null)
  };
}

function supplierInput(input, existing = {}) {
  const source = input.source === undefined ? existing.channel : text(input.source, 'source', 50);
  const country = input.country === undefined ? existing.country : text(input.country, 'country', 10);
  const city = input.city === undefined ? existing.city : text(input.city, 'city', 100);
  const location = input.location === undefined ? undefined : text(input.location, 'location', 120);
  const status = input.status === undefined ? existing.verificationStatus : text(input.status, 'status', 40);
  const incoterm = input.incotermDefault === undefined ? existing.incotermDefault : text(input.incotermDefault, 'incotermDefault', 3);
  if (status !== undefined && !VERIFICATION.has(status)) throw httpError(422, 'status must be Verified, In Review, Unverified, or Blocked');
  if (incoterm !== undefined && !INCOTERMS.has(incoterm)) throw httpError(422, 'incotermDefault must be FOB, EXW, CIF, or DDP');
  const out = {
    ...existing,
    ...(input.name !== undefined ? { name: text(input.name, 'name', 160) } : {}),
    ...(source !== undefined ? { channel: source } : {}),
    ...(country !== undefined ? { country } : {}),
    ...(city !== undefined ? { city } : {}),
    ...(input.province !== undefined ? { province: text(input.province, 'province', 100, { allowEmpty: true }) } : {}),
    ...(input.entityType !== undefined ? { entityType: text(input.entityType, 'entityType', 60) } : {}),
    ...(status !== undefined ? { verificationStatus: status } : {}),
    ...(incoterm !== undefined ? { incotermDefault: incoterm } : {}),
    ...(input.paymentTerms !== undefined ? { paymentTerms: text(input.paymentTerms, 'paymentTerms', 200, { allowEmpty: true }) } : {}),
    ...(input.defectPolicy !== undefined ? { defectPolicy: text(input.defectPolicy, 'defectPolicy', 200, { allowEmpty: true }) } : {}),
    ...(input.listingUrl !== undefined ? { listingUrl: text(input.listingUrl, 'listingUrl', 600, { allowEmpty: true }) } : {}),
    ...(input.evidenceId !== undefined ? { evidenceId: text(input.evidenceId, 'evidenceId', 80, { allowEmpty: true }) } : {}),
    ...(input.leadTimeDays !== undefined ? { leadTimeDays: input.leadTimeDays === null ? null : integer(input.leadTimeDays, 'leadTimeDays', 365) } : {}),
    ...(input.sampleLeadDays !== undefined ? { sampleLeadDays: input.sampleLeadDays === null ? null : integer(input.sampleLeadDays, 'sampleLeadDays', 180) } : {}),
    ...(input.tradeAssurance !== undefined ? { tradeAssurance: input.tradeAssurance } : {}),
    ...(input.categories !== undefined ? { categories: input.categories } : {})
  };
  if (location !== undefined && city === undefined) {
    const [first, ...rest] = location.split(',').map(part => part.trim());
    out.city = first || 'Unknown';
    out.country = rest.join(', ') || country || 'Unknown';
  }
  if (input.tradeAssurance !== undefined && typeof input.tradeAssurance !== 'boolean') throw httpError(422, 'tradeAssurance must be a boolean');
  if (input.categories !== undefined && (!Array.isArray(input.categories) || input.categories.length > 10 || input.categories.some(x => typeof x !== 'string' || x.length > 80))) {
    throw httpError(422, 'categories must be an array of at most 10 strings (80 characters each)');
  }
  return out;
}

function productInput(input, existing = {}) {
  const out = {
    ...existing,
    ...(input.name !== undefined || input.title !== undefined ? { title: text(input.name ?? input.title, 'name', 200) } : {}),
    ...(input.category !== undefined ? { category: text(input.category, 'category', 80) } : {}),
    ...(input.status !== undefined || input.complianceStatus !== undefined ? { complianceStatus: text(input.status ?? input.complianceStatus, 'status', 40, { allowEmpty: true }) } : {}),
    ...(input.image !== undefined ? { image: text(input.image, 'image', 300, { allowEmpty: true }) } : {}),
    ...(input.hsnCode !== undefined ? { hsnCode: text(input.hsnCode, 'hsnCode', 32, { allowEmpty: true }) } : {}),
    ...(input.proposedQty !== undefined ? { proposedQty: integer(input.proposedQty, 'proposedQty', 10000) } : {})
  };
  if (!out.title || !out.category) throw httpError(422, 'name and category are required');
  return out;
}

function requestedLimit(value) {
  if (value === null) return 100;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw httpError(422, 'limit must be an integer from 1 to 500');
  return limit;
}

export function createApp({ db, getApiKey, openapi = OPENAPI }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: MAX_BODY_BYTES, strict: true }));
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('origin');
    const allowedOrigin = process.env.API_CORS_ORIGIN || '';
    if (origin && allowedOrigin && origin === allowedOrigin) {
      res.set('Access-Control-Allow-Origin', allowedOrigin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });

  app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok', apiVersion: 'v1', authConfigured: Boolean(getApiKey()) }));
  app.get('/api/v1/openapi.json', (_req, res) => res.json(openapi));

  app.use('/api/v1', (req, res, next) => {
    const key = getApiKey();
    if (!key) return res.status(503).json({ error: 'API is disabled until M2C_API_KEY is configured' });
    const auth = req.get('authorization') || '';
    if (!auth.startsWith('Bearer ') || !safeEqual(auth.slice(7), key)) return res.status(401).json({ error: 'A valid Bearer API key is required' });
    next();
  });

  app.get('/api/v1/suppliers', async (req, res, next) => {
    try {
      const limit = requestedLimit(req.query.limit ?? null);
      const snap = await db.collection('suppliers').orderBy('name').limit(limit).get();
      const q = String(req.query.q || '').trim().toLowerCase();
      const data = snap.docs.map(doc => supplierOut(doc.data())).filter(item => !q || JSON.stringify(item).toLowerCase().includes(q));
      res.json({ data, count: data.length });
    } catch (error) { next(error); }
  });
  app.post('/api/v1/suppliers', async (req, res, next) => {
    try {
      const input = req.body || {};
      const supplierId = id(input.id || `SUP-${randomUUID().slice(0, 8)}`);
      const data = supplierInput(input);
      data.id = supplierId;
      if (!data.name || !data.country || !data.city || !data.channel || !data.entityType || !data.verificationStatus || !data.incotermDefault) {
        throw httpError(422, 'name, source, country, city (or location), entityType, status, and incotermDefault are required');
      }
      data.docs = Object.fromEntries(DOC_KEYS.map(key => [key, false]));
      data.updatedAt = FieldValue.serverTimestamp();
      await db.collection('suppliers').doc(supplierId).create(data);
      res.status(201).json({ data: supplierOut({ ...data, updatedAt: new Date().toISOString() }) });
    } catch (error) {
      if (error.code === 6 || error.code === 'already-exists') return res.status(409).json({ error: 'id already exists' });
      next(error);
    }
  });
  app.get('/api/v1/suppliers/:id', async (req, res, next) => {
    try {
      const supplierId = id(req.params.id);
      const snap = await db.collection('suppliers').doc(supplierId).get();
      return snap.exists ? res.json({ data: supplierOut(snap.data()) }) : res.status(404).json({ error: 'Record not found' });
    } catch (error) { next(error); }
  });
  app.patch('/api/v1/suppliers/:id', async (req, res, next) => {
    try {
      const supplierId = id(req.params.id);
      const ref = db.collection('suppliers').doc(supplierId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Record not found' });
      const patch = supplierInput(req.body || {}, snap.data());
      patch.updatedAt = FieldValue.serverTimestamp();
      await ref.update(patch);
      const after = await ref.get();
      res.json({ data: supplierOut(after.data()) });
    } catch (error) { next(error); }
  });

  app.get('/api/v1/products', async (req, res, next) => {
    try {
      const limit = requestedLimit(req.query.limit ?? null);
      const snap = await db.collection('skus').orderBy('title').limit(limit).get();
      const q = String(req.query.q || '').trim().toLowerCase();
      const data = snap.docs.map(doc => productOut(doc.data())).filter(item => !q || JSON.stringify(item).toLowerCase().includes(q));
      res.json({ data, count: data.length });
    } catch (error) { next(error); }
  });
  app.post('/api/v1/products', async (req, res, next) => {
    try {
      const input = req.body || {};
      const productId = id(input.id || `SKU-${randomUUID().slice(0, 8)}`);
      const data = productInput(input);
      data.id = productId;
      data.complianceStatus ||= 'In Review';
      data.proposedQty ??= 0;
      data.updatedAt = FieldValue.serverTimestamp();
      const skuRef = db.collection('skus').doc(productId);
      const inventoryRef = db.collection('inventory').doc(productId);
      await db.runTransaction(async transaction => {
        transaction.create(skuRef, data);
        transaction.create(inventoryRef, { sku: productId, onHand: 0, reserved: 0, reorderAt: 10, updatedAt: FieldValue.serverTimestamp() });
      });
      res.status(201).json({ data: productOut(data) });
    } catch (error) {
      if (error.code === 6 || error.code === 'already-exists') return res.status(409).json({ error: 'id already exists' });
      next(error);
    }
  });
  app.get('/api/v1/products/:id', async (req, res, next) => {
    try {
      const productId = id(req.params.id);
      const snap = await db.collection('skus').doc(productId).get();
      return snap.exists ? res.json({ data: productOut(snap.data()) }) : res.status(404).json({ error: 'Record not found' });
    } catch (error) { next(error); }
  });
  app.patch('/api/v1/products/:id', async (req, res, next) => {
    try {
      const productId = id(req.params.id);
      const ref = db.collection('skus').doc(productId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Record not found' });
      const patch = productInput(req.body || {}, snap.data());
      patch.updatedAt = FieldValue.serverTimestamp();
      await ref.update(patch);
      const after = await ref.get();
      res.json({ data: productOut(after.data()) });
    } catch (error) { next(error); }
  });

  app.get('/api/v1/inventory', async (req, res, next) => {
    try {
      const limit = requestedLimit(req.query.limit ?? null);
      const snap = await db.collection('inventory').orderBy('sku').limit(limit).get();
      const data = snap.docs.map(doc => inventoryOut(doc.data(), doc.id));
      res.json({ data, count: data.length });
    } catch (error) { next(error); }
  });
  app.get('/api/v1/inventory/:sku', async (req, res, next) => {
    try {
      const sku = id(req.params.sku, 'sku');
      const snap = await db.collection('inventory').doc(sku).get();
      return snap.exists ? res.json({ data: inventoryOut(snap.data(), sku) }) : res.status(404).json({ error: 'Inventory record not found' });
    } catch (error) { next(error); }
  });
  app.patch('/api/v1/inventory/:sku', async (req, res, next) => {
    try {
      const sku = id(req.params.sku, 'sku');
      const input = req.body || {};
      const patch = {};
      for (const key of ['onHand', 'reserved', 'reorderAt']) if (input[key] !== undefined) patch[key] = integer(input[key], key);
      if (!Object.keys(patch).length) throw httpError(422, 'At least one of onHand, reserved, or reorderAt is required');
      const product = await db.collection('skus').doc(sku).get();
      if (!product.exists) return res.status(404).json({ error: 'Product not found' });
      patch.sku = sku;
      patch.updatedAt = FieldValue.serverTimestamp();
      const ref = db.collection('inventory').doc(sku);
      await ref.set(patch, { merge: true });
      const snap = await ref.get();
      res.json({ data: inventoryOut(snap.data(), sku) });
    } catch (error) { next(error); }
  });

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });
    if (error instanceof SyntaxError) return res.status(400).json({ error: 'Request body must be valid JSON' });
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('API request failed', error?.code || error?.name || 'Error');
    return res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}

const db = new Firestore({ projectId: PROJECT_ID, databaseId: DATABASE_ID });
const app = createApp({ db, getApiKey: () => API_KEY.value() });

export const api = onRequest({
  region: 'us-central1',
  maxInstances: 5,
  timeoutSeconds: 60,
  memory: '256MiB',
  secrets: [API_KEY]
}, app);
